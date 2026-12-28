import { useEffect, useMemo, useState } from 'react'
import { AccountChangedError, ApiError } from '../../lib/api'
import { toDateText } from '../../lib/date'
import { Avatar, Icon } from './BoardArt'
import { Confirm } from './MemberEditor'
import {
  changeReply,
  fetchReplies,
  reply,
  recent,
  reason,
  type Item,
  type Reply,
} from './memberApi'
import s from './members.module.css'

import { Save, Manage, type Actions } from './MemberActions'
function useDraft() {
  // 같은 문구를 다시 입력해도 새 초안이므로 제출 당시 객체만 비운다.
  const [draft, set] = useState({ text: '' })
  const [uncertain, setUncertain] = useState<typeof draft>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  return {
    pending,
    setPending,
    error,
    setError,
    hasUncertainReply: !!uncertain,
    needsCheck: uncertain === draft,
    markUncertain: () => setUncertain(draft),
    text: draft.text,
    change: (text: string) => {
      setUncertain(undefined)
      set({ text })
    },
    clearSubmitted: () => {
      setUncertain(undefined)
      set((current) => (current === draft ? { text: '' } : current))
    },
  }
}
function Thread({
  item,
  actions,
  show,
}: {
  item: Item
  actions: Actions
  show: boolean
}) {
  const draft = useDraft()
  const [rows, setRows] = useState<Reply[]>([]),
    [editError, setEditError] = useState(''),
    [savingEdit, setSavingEdit] = useState(false)
  const [editing, edit] = useState<Reply | null>(null),
    [text, change] = useState(''),
    [deleting, remove] = useState<Reply | null>(null)
  const busy = draft.pending || savingEdit || !!deleting
  const [limit, more] = useState(50),
    [retry, again] = useState(0)
  // 다시 펼쳤을 때도 이번 조회가 끝나야 재등록할 수 있다.
  const query = useMemo(
    () => ({ show, id: item.id, replies: item.replies, limit, retry }),
    [show, item.id, item.replies, limit, retry],
  )
  const [result, setResult] = useState<{
    query: typeof query
    error?: string
  }>()
  const isLoaded = result?.query === query
  const loadError = isLoaded && result.error
  useEffect(() => {
    if (!query.show) return
    const { id, limit } = query
    let live = true
    async function load() {
      const data = await fetchReplies(id)
      while (data.length < limit && data.length > 0 && data.length % 50 === 0) {
        const next = await fetchReplies(id, data[data.length - 1].id)
        if (!next.length) break
        data.push(...next)
      }
      if (live) {
        setRows(data)
        setResult({ query })
      }
    }
    load().catch((e) => {
      if (live)
        setResult({ query, error: reason(e) || '답글을 불러오지 못했습니다.' })
    })
    return () => {
      live = false
    }
  }, [query])
  if (!show) return null
  // 피드의 답글 수는 응답이 끊기기 전 값일 수 있다.
  const hasMore =
    rows.length >= limit &&
    (item.replies > rows.length ||
      (draft.hasUncertainReply && rows.length % 50 === 0))
  async function submit() {
    if (busy || !(editing ? text : draft.text).trim()) return
    const setSubmitError = editing ? setEditError : draft.setError
    const setPending = editing ? setSavingEdit : draft.setPending
    setPending(true)
    try {
      if (editing) {
        await changeReply(item.id, editing.id, text)
        setRows((rows) =>
          rows.map((r) => (r.id === editing.id ? { ...r, content: text } : r)),
        )
        edit(null)
      } else {
        await reply(item.id, draft.text)
        draft.clearSubmitted()
        more(Math.max(limit, item.replies + 1))
      }
      setSubmitError('')
      again((n) => n + 1)
      actions.refresh()
    } catch (e) {
      const rejected =
        e instanceof AccountChangedError ||
        (e instanceof ApiError &&
          e.status >= 400 &&
          e.status < 500 &&
          e.status !== 408)
      if (editing || rejected) {
        setSubmitError(reason(e))
      } else {
        draft.setError('')
        draft.markUncertain()
        again((n) => n + 1)
      }
    } finally {
      setPending(false)
    }
  }
  const cancelEdit = (
    <button
      type="button"
      disabled={busy}
      onClick={() => {
        edit(null)
        setEditError('')
      }}
    >
      취소
    </button>
  )
  return (
    <div className={s.thread}>
      {rows.map((r) => (
        <div className={s.reply} key={r.id}>
          <b>{r.name ?? '탈퇴한 부원'}</b>{' '}
          <small>
            {toDateText(r.createdAt)}{' '}
            {r.adminEdited ? '· 관리자 수정' : r.editedAt ? '· 수정됨' : ''}
          </small>
          {editing?.id === r.id && editError && <p role="alert">{editError}</p>}
          {editing?.id === r.id ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void submit()
              }}
            >
              <input
                aria-label="답글 수정"
                readOnly={busy}
                maxLength={500}
                value={text}
                onChange={(e) => change(e.target.value)}
              />
              <button disabled={!text.trim() || busy}>저장</button>
              {cancelEdit}
            </form>
          ) : (
            <>
              <p>{r.content}</p>
              {actions.can(r.authorId) && (
                <div className={s.manage}>
                  <button
                    disabled={busy || !!editing}
                    onClick={() => {
                      edit(r)
                      change(r.content)
                    }}
                  >
                    답글 수정
                  </button>
                  <button
                    disabled={busy || !!editing}
                    onClick={() => remove(r)}
                  >
                    답글 삭제
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      ))}
      {editing && !rows.some((r) => r.id === editing.id) && (
        <div className={s.reply}>
          <p role="alert">
            수정 중인 답글이 현재 목록에 없습니다. 다른 답글을 작성하려면 수정을
            취소해 주세요.
          </p>
          {editError && <p role="alert">{editError}</p>}
          <input aria-label="답글 수정 초안" readOnly value={text} />
          {cancelEdit}
        </div>
      )}
      {hasMore && (
        <button onClick={() => more(limit + 50)}>답글 더 보기</button>
      )}
      {loadError && (
        <p role="alert">
          {loadError}{' '}
          <button onClick={() => again((n) => n + 1)}>다시 시도</button>
        </p>
      )}
      {draft.hasUncertainReply && (
        <>
          <p role="alert" className={s.error}>
            앞서 보낸 답글의 등록 여부를 알 수 없습니다. 다시 등록하면 중복될 수
            있습니다.{' '}
            {hasMore
              ? '답글 더 보기를 눌러 끝까지 확인해 주세요.'
              : '답글 목록을 확인해 주세요.'}
          </p>
          <div className={s.manage}>
            {!loadError && (
              <button
                type="button"
                disabled={!isLoaded}
                onClick={() => again((n) => n + 1)}
              >
                {isLoaded ? '답글 새로고침' : '목록 확인 중…'}
              </button>
            )}
            {draft.needsCheck && (
              <button
                type="button"
                disabled={
                  busy || !!editing || !isLoaded || !!loadError || hasMore
                }
                onClick={() => void submit()}
              >
                목록 확인 후 다시 등록
              </button>
            )}
          </div>
        </>
      )}
      {draft.error && <p role="alert">{draft.error}</p>}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!editing && !draft.needsCheck) void submit()
        }}
      >
        <input
          value={draft.text}
          aria-label="답글"
          placeholder="답글 쓰기"
          maxLength={500}
          onChange={(e) => draft.change(e.target.value)}
        />
        <button
          disabled={!draft.text.trim() || busy || !!editing || draft.needsCheck}
        >
          등록 ↑
        </button>
      </form>
      {deleting && (
        <Confirm
          title={deleting.content}
          close={() => remove(null)}
          remove={async () => {
            await changeReply(item.id, deleting.id)
            again((n) => n + 1)
            actions.refresh()
          }}
        />
      )}
    </div>
  )
}
function Post({
  item,
  actions,
  focus,
}: {
  item: Item
  actions: Actions
  focus: boolean
}) {
  const [expanded, toggle] = useState(focus)
  const total = item.choices.reduce((a, c) => a + c.count, 0)
  const show = expanded
  return (
    <article tabIndex={-1} id={'post-' + item.id}>
      <div className={s.by}>
        <Avatar id={item.authorId} />
        <b>{item.name ?? '탈퇴한 부원'}</b>
        {toDateText(item.createdAt)}
        {item.updatedAt !== item.createdAt ? ' · 수정됨' : ''}
      </div>
      <Save item={item} actions={actions} />
      <h2>{item.title}</h2>
      <p>{item.content}</p>
      {item.choices.length > 0 && (
        <div className={s.vote}>
          {item.choices.map((c) => (
            <button
              key={c.slot}
              disabled={actions.busy}
              aria-pressed={c.selected}
              style={{
                ['--pct' as string]: (100 * c.count) / (total || 1) + '%',
              }}
              onClick={() => actions.choose(item, c.selected ? null : c.slot)}
            >
              <span>{c.label}</span>
              <b>
                {c.selected ? '✓ ' : ''}
                {c.count}명
              </b>
            </button>
          ))}
          <small>
            {total}명 참여 ·{' '}
            {item.choices.some((c) => c.selected)
              ? '다시 누르면 투표가 취소돼요'
              : '하나만 선택할 수 있어요'}
          </small>
        </div>
      )}
      <div className={s.actions}>
        <button
          disabled={actions.busy}
          className={s.heart}
          aria-pressed={item.liked}
          onClick={() => actions.mark(item, 'LIKE')}
        >
          <Icon name="heart" />
          <span className={s.sr}>좋아요 </span>
          {item.likes}
        </button>
        <button aria-expanded={show} onClick={() => toggle(!show)}>
          <Icon name="reply" />
          답글 {item.replies}
        </button>
        <Manage item={item} actions={actions} />
      </div>
      <Thread show={show} item={item} actions={actions} />
    </article>
  )
}

export function Community({
  items,
  actions,
  children,
  jump,
  focused,
}: {
  items: Item[]
  actions: Actions
  children: React.ReactNode
  jump: (id: number) => void
  focused: boolean
}) {
  const [latest, set] = useState<Reply[]>([])
  useEffect(() => {
    let live = true
    recent()
      .then((rows) => {
        if (live) set(rows)
      })
      .catch(() => {
        if (live) set([])
      })
    return () => {
      live = false
    }
  }, [items])
  const pick = items.find((n) => /모임|합평회|모집/.test(n.title)) ?? items[0]
  return (
    <div className={s.layout}>
      <section aria-label="피드">
        {children}
        {items.map((item) => (
          <Post
            key={`${item.id}-${focused}`}
            item={item}
            actions={actions}
            focus={focused}
          />
        ))}
      </section>
      <aside>
        {pick && (
          <button
            data-cover="0"
            className={s.feature}
            onClick={() => jump(pick.id)}
          >
            <span>함께 읽기　/　{pick.name ?? '탈퇴한 부원'}</span>
            <b>{pick.title}</b>
            <Icon name="arrow" />
          </button>
        )}
        {latest.length > 0 && (
          <>
            <h2>최근 답글</h2>
            <div className={s.jumps}>
              {latest.map((r) => (
                <button
                  className={s.jump}
                  key={r.id}
                  onClick={() => jump(r.postId)}
                >
                  <span>{r.content}</span>
                  <small>
                    {r.name ?? '탈퇴한 부원'} ·{' '}
                    {items.find((i) => i.id === r.postId)?.title ??
                      toDateText(r.createdAt)}
                  </small>
                </button>
              ))}
            </div>
          </>
        )}
      </aside>
    </div>
  )
}
