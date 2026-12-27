import '../../styles/member-board.css'
import { useEffect, useState } from 'react'
import type { AuthUser } from '../../lib/session'
import { useAuth } from '../../lib/useAuth'
import type { Actions } from './MemberActions'
import { BoardHeader } from '../../components/BoardHeader'
import { MemberEditor, type Draft, Confirm } from './MemberEditor'
import * as api from './memberApi'
import s from './members.module.css'

const blank: Draft = { title: '', content: '', options: [], files: [] }
type Props = {
  section: api.Section
  view: React.ComponentType<{
    items: api.Item[]
    actions: Actions
    focused: boolean
    jump: (id: number) => void
    children: React.ReactNode
  }>
}
export function MemberBoard({ section, view }: Props) {
  const { session } = useAuth()
  return session ? (
    <Board
      key={section + session.user.id}
      section={section}
      user={session.user}
      view={view}
    />
  ) : null
}

function Board({ section, user, view: View }: Props & { user: AuthUser }) {
  const archive = section === 'ARCHIVE'
  const tabs = archive
    ? ['전체', '스터디', 'CTF', '세미나', '기록', '저장함']
    : ['전체', '내 글', '저장한 글']
  const [query, search] = useState(''),
    [tab, choose] = useState('전체'),
    [page, go] = useState(0)
  const [version, update] = useState(0),
    [busy, wait] = useState(false),
    [error, warn] = useState('')
  const [draft, store] = useState(blank),
    [editor, edit] = useState<api.Item | 'new' | null>(null),
    [deleting, remove] = useState<api.Item | null>(null)
  const [focus, jump] = useState<number | null>(null)
  const [loaded, load] = useState<{
    key: string
    data?: api.Page
    error?: string
  }>()
  const key = JSON.stringify([query, tab, page, focus])
  const current = loaded?.key === key ? loaded : undefined
  const data = current?.data ?? (!current && archive ? loaded?.data : undefined)
  const refresh = () => update((n) => n + 1)
  useEffect(() => {
    let active = true
    const timer = setTimeout(
      async () => {
        try {
          let data: api.Page
          if (focus) {
            // 다른 페이지의 최근 답글에서도 원문을 열 수 있다.
            const result = await api.list(section, 0, '전체', '', focus)
            data = result
            if (!data.content.length) throw new Error('글을 찾을 수 없습니다.')
          } else data = await api.list(section, page, tab, query.trim())
          if (active) {
            const lastPage = Math.max(0, data.totalPages - 1)
            if (page > 0 && !data.content.length && page !== lastPage)
              go(lastPage)
            else load({ key, data })
          }
        } catch (e) {
          if (active) load({ key, error: api.reason(e) })
        }
      },
      query ? 220 : 0,
    )
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [section, page, query, tab, focus, key, version])
  async function mutate(operation: Promise<void>) {
    wait(true)
    warn('')
    try {
      await operation
      refresh()
    } catch (e) {
      warn(api.reason(e))
    } finally {
      wait(false)
    }
  }
  const actions: Actions = {
    busy,
    refresh,
    can: (id) => id === user.id || user.role === 'ADMIN',
    edit,
    remove,
    mark: (n, kind) =>
      void mutate(
        api.mark(section, n.id, kind, kind === 'LIKE' ? !n.liked : !n.saved),
      ),
    choose: (n, slot) => void mutate(api.vote(n.id, slot)),
  }
  function reset() {
    jump(null)
    search('')
    choose('전체')
    go(0)
    warn('')
  }
  const filters = (
    <div className={s.tabs}>
      {tabs.map((t) => (
        <button
          key={t}
          aria-pressed={!focus && t === tab}
          onClick={() => {
            jump(null)
            choose(t)
            go(0)
          }}
        >
          {t}
        </button>
      ))}
    </div>
  )
  const message = !current ? (
    <p role="status" className={s.empty}>
      불러오는 중입니다.
    </p>
  ) : current.error ? (
    <p className={s.error} role="alert">
      {current.error} <button onClick={refresh}>다시 시도</button>
    </p>
  ) : !data?.content.length ? (
    <p className={s.empty}>
      {query
        ? '검색 결과가 없습니다.'
        : tab.startsWith('저장')
          ? '저장한 항목이 없습니다.'
          : '아직 글이 없습니다.'}
    </p>
  ) : null
  return (
    <div className={s.root}>
      <BoardHeader
        title={archive ? '자료게시판' : '자유게시판'}
        query={query}
        placeholder={archive ? '자료명, 작성자 검색' : '글, 작성자 검색'}
        onSearch={(value) => {
          search(value)
          go(0)
          jump(null)
        }}
        action={{
          label: archive ? '자료 올리기' : '글쓰기',
          open: () => edit('new'),
        }}
      />
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
      <View
        items={data?.content ?? []}
        actions={actions}
        focused={!!focus}
        jump={(id) => {
          reset()
          jump(id)
          window.scrollTo({
            top: 0,
            behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
              ? 'instant'
              : 'smooth',
          })
        }}
      >
        {archive ? filters : <div className={s.tools}>{filters}</div>}
        {focus && <button onClick={reset}>← 전체 글로 돌아가기</button>}
        {!archive && message}
      </View>
      {archive && message}
      {data && data.totalPages > 1 && (
        <nav className={s.pager} aria-label="게시판 페이지">
          <button
            disabled={!page}
            onClick={() => {
              go(page - 1)
              window.scrollTo(0, 0)
            }}
          >
            이전
          </button>
          <span>
            {page + 1} / {data.totalPages}
          </span>
          <button
            disabled={page + 1 >= data.totalPages}
            onClick={() => {
              go(page + 1)
              window.scrollTo(0, 0)
            }}
          >
            다음
          </button>
        </nav>
      )}
      {editor && (
        <MemberEditor
          key={editor === 'new' ? 'new' : editor.id}
          section={section}
          item={editor === 'new' ? undefined : editor}
          draft={draft}
          close={(form) => {
            if (editor === 'new') store(form)
            edit(null)
          }}
          done={() => {
            if (editor === 'new') {
              reset()
              store(blank)
            }
            edit(null)
            refresh()
          }}
        />
      )}
      {deleting && (
        <Confirm
          title={deleting.title}
          close={() => remove(null)}
          remove={async () => {
            await api.removePost(section, deleting.id)
            jump(null)
            refresh()
          }}
        />
      )}
    </div>
  )
}
