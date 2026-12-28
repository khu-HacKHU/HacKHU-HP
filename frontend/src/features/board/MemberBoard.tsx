import { useEffect, useState } from 'react'
import { ApiError } from '../../lib/api'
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
  const [busy, wait] = useState(false),
    [error, warn] = useState('')
  const [draft, store] = useState(blank),
    [editor, edit] = useState<api.Item | 'new' | null>(null),
    [deleting, remove] = useState<api.Item | null>(null)
  const [focus, jump] = useState<number | null>(null)
  const [loaded, load] = useState<{
    key: string
    version?: number
    data?: api.Page
    error?: string
  }>()
  const key = JSON.stringify([query, tab, page, focus])
  const current = loaded?.key === key ? loaded : undefined
  const data = current?.data ?? (!current && archive ? loaded?.data : undefined)
  const [request, update] = useState({ key, generation: 0, version: 0 })
  // 같은 조회로 돌아와도 이전 글이나 늦게 끝난 답글 요청을 이어받지 않는다.
  if (request.key !== key) {
    update({
      key,
      generation: request.generation + 1,
      version: request.version + 1,
    })
    if (!archive) load(undefined)
  }
  const refresh = (generation?: number) =>
    update((latest) =>
      generation === undefined || latest.generation === generation
        ? { ...latest, version: latest.version + 1 }
        : latest,
    )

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
            else load({ key, data, version: request.version })
          }
        } catch (e) {
          if (!active) return
          const transient =
            e instanceof TypeError ||
            e instanceof SyntaxError ||
            (e instanceof ApiError &&
              (e.status === 408 || e.status === 429 || e.status >= 500))
          // 글이 사라지면 그 안에서 작성 중인 답글과 등록 안내도 사라진다.
          load((last) => ({
            key,
            error: transient ? '목록을 불러오지 못했습니다.' : api.reason(e),
            data:
              section === 'FREE' && transient && last?.key === key
                ? last.data
                : undefined,
          }))
        }
      },
      query ? 220 : 0,
    )
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [section, page, query, tab, focus, key, request])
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
    // 수정과 토글은 현재 값으로 다음 요청을 만들므로 새 목록을 받을 때까지 막는다.
    busy: busy || current?.version !== request.version,
    refresh: () => refresh(request.generation),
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
      {current.error} <button onClick={() => refresh()}>다시 시도</button>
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
  const controls = (
    <>
      {archive ? filters : <div className={s.tools}>{filters}</div>}
      {focus && <button onClick={reset}>← 전체 글로 돌아가기</button>}
      {!archive && message}
    </>
  )
  return (
    <div className={s.root} data-member-board>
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
      {!archive && !data ? (
        controls
      ) : (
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
          {controls}
        </View>
      )}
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
            if (!archive) {
              load((last) => {
                if (last?.key !== key || !last.data) return last
                const content = last.data.content.filter(
                  (item) => item.id !== deleting.id,
                )
                return { ...last, data: { ...last.data, content } }
              })
            }
            jump(null)
            refresh()
          }}
        />
      )}
    </div>
  )
}
