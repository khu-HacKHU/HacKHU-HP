import '../../styles/reset.css'
import { useReflow } from '../../lib/useReflow'
import { PageMessage } from '../../components/Placeholder'
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { ApiError } from '../../lib/api'
import { useAuth } from '../../lib/useAuth'
import { ROLE_LABEL } from '../../components/roleLabel'
import { getSession, type AuthUser } from '../../lib/session'
import { canManageSignups } from './permissions'
import {
  approveUser,
  rejectUser,
  changeUserRole,
  resetMemberPassword,
  adminDirectory,
  type AssignableRole,
  type AdminUser,
} from './api'
import {
  MemberDetails,
  Review,
  Names,
  Icon,
  type Intent,
} from './MemberDetails'
import { roles, dateLabel } from './adminModel'
import s from './admin.module.css'

const media = () => window.matchMedia?.('(max-width:820px)')
function subscribe(fn: () => void) {
  const q = media()
  q?.addEventListener?.('change', fn)
  return () => q?.removeEventListener?.('change', fn)
}
const reduced = () =>
  window.matchMedia?.('(prefers-reduced-motion:reduce)').matches ?? false
const size = 8
type View = {
  q: string
  filter: AssignableRole | null
  desc: boolean
  id?: number
  page: number
  collapsed?: boolean
}
const empty: View = { q: '', filter: null, desc: false, page: 0 }
type Message = { text: string; failed?: boolean; member?: number }
export function ApprovalsPage() {
  const { session, restoring } = useAuth()
  if (restoring) return null
  if (!session || !canManageSignups(session.user))
    return (
      <PageMessage
        title="회원 운영"
        body="운영진만 볼 수 있는 화면입니다."
        alert
        {...(!session ? { to: '/login', action: '로그인하러 가기' } : {})}
      />
    )
  return <AdminDesk key={session.user.id} actor={session.user} />
}

function AdminDesk({ actor }: { actor: AuthUser }) {
  const pending = useLocation().pathname !== '/admin/members'
  const mode = pending ? 'approvals' : 'members'
  const navigate = useNavigate()
  const mobile = useSyncExternalStore(subscribe, () => !!media()?.matches)
  const [views, save] = useState({
    approvals: empty,
    members: { ...empty, desc: true },
  })
  const view = views[mode]
  function patch(fields: Partial<View>) {
    save((v) => ({ ...v, [mode]: { ...v[mode], ...fields } }))
  }
  function filter(fields: Partial<View>) {
    patch({ id: undefined, page: 0, collapsed: false, ...fields })
  }
  const [revision, reload] = useState(0)
  const [loaded, load] = useState<{
    mode: string
    rows: AdminUser[]
    error?: boolean
  }>()
  const [busy, lock] = useState(false)
  const [issued, issue] = useState(false)
  const [picked, select] = useState<number[] | null>(null)
  const [review, ask] = useState<{ action: Intent; targets: AdminUser[] }>()
  const [result, display] = useState<string>()
  const [problem, warn] = useState('')
  const [note, tell] = useState<Message>()
  const [dir, direction] = useState(1)
  const root = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLElement>(null)
  const anchor = useRef<number | null>(null)
  const all = useRef<HTMLInputElement>(null)
  const scope = useRef<AbortController | null>(null)
  const [lastMode, remember] = useState(mode)
  if (lastMode !== mode) {
    remember(mode)
    select(null)
    tell(undefined)
    ask(undefined)
    display(undefined)
    warn('')
    issue(false)
  }
  useEffect(() => {
    const controller = new AbortController()
    scope.current = controller
    adminDirectory(pending, controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted) load({ mode, rows })
      })
      .catch(() => {
        if (!controller.signal.aborted) load({ mode, rows: [], error: true })
      })
    return () => {
      controller.abort()
    }
  }, [mode, pending, revision])
  useEffect(() => {
    if (!note || note.failed) return
    const id = setTimeout(() => tell(undefined), note.member ? 5700 : 3000)
    return () => clearTimeout(id)
  }, [note])
  useEffect(() => {
    function key(e: globalThis.KeyboardEvent) {
      if (review || busy || e.ctrlKey || e.metaKey || e.altKey || e.isComposing)
        return
      if (
        e.key === '/' &&
        e.target !== root.current?.querySelector('input[type=search]')
      ) {
        e.preventDefault()
        const input = root.current?.querySelector<HTMLInputElement>('#query')
        input?.focus()
        input?.select()
      }
      if (e.key === 'Escape' && picked !== null) select(null)
      else if (
        e.key === 'Escape' &&
        mobile &&
        e.target !== root.current?.querySelector('#query')
      )
        root.current
          ?.querySelector<HTMLButtonElement>('.row[aria-expanded=true]')
          ?.click()
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [busy, review, mobile, picked])
  const data = loaded?.mode === mode ? loaded : undefined
  const users = data?.rows ?? []
  const count = users.filter((u) => u.role === 'PENDING').length
  const items = users
    .filter(
      (u) =>
        (u.role === 'PENDING') === pending &&
        (!view.filter || u.role === view.filter) &&
        [u.name, u.email].some((v) =>
          v.toLowerCase().includes(view.q.trim().toLowerCase()),
        ),
    )
    .sort(
      (a, b) =>
        (Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id - b.id) *
        (view.desc ? -1 : 1),
    )
  const rows = useReflow<HTMLDivElement>(
    '.row[data-id]',
    items.map((n) => n.id).join(','),
  )
  const idx = items.findIndex((u) => u.id === view.id)
  const pages = Math.ceil(items.length / size)
  const page =
    idx >= 0
      ? Math.floor(idx / size)
      : Math.max(0, Math.min(view.page, pages - 1))
  const index = idx >= 0 ? idx : page * size
  const batch = pending && picked !== null
  const who = batch || (mobile && view.collapsed) ? undefined : items[index]
  const pendingById = new Map(
    users.filter((u) => u.role === 'PENDING').map((u) => [u.id, u]),
  )
  const selected = (picked ?? []).flatMap((id) => pendingById.get(id) ?? [])
  const shown = items.filter((u) => picked?.includes(u.id)).length
  const outside = selected.length - shown
  useLayoutEffect(() => {
    if (all.current)
      all.current.indeterminate = shown > 0 && shown < items.length
  }, [shown, items.length, batch])
  useLayoutEffect(() => {
    const tab = root.current?.querySelector<HTMLElement>(
      '.sections [aria-current]',
    )
    const line = bar.current
    if (!tab || !line) return
    function position() {
      if (tab && line) {
        line.style.transform = 'translateX(' + tab.offsetLeft + 'px)'
        line.style.width = tab.offsetWidth + 'px'
      }
    }
    position()
    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(position)
    observer?.observe(tab.parentElement!)
    return () => observer?.disconnect()
  }, [mode, count])
  useLayoutEffect(() => {
    if (anchor.current === null || !who) return
    const profile = root.current?.querySelector('#profile')
    const top = anchor.current
    anchor.current = null
    if (!profile || !mobile) return
    if (top === -1 && !reduced())
      profile.animate?.(
        [
          { opacity: 0, transform: 'translateY(-8px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 320, easing: 'cubic-bezier(.2,.72,.2,1)' },
      )
    if (top >= 80 && top < window.innerHeight - 130)
      window.scrollBy({
        top: profile.getBoundingClientRect().top - top,
        behavior: 'instant',
      })
    else
      profile.scrollIntoView({
        behavior: reduced() ? 'instant' : 'smooth',
        block: 'start',
      })
  }, [index, who, mobile, view.collapsed])
  function pick(i: number, fromRow = false) {
    const u = items[i]
    if (!u || busy) return
    const profile = root.current?.querySelector<HTMLElement>('#profile')
    profile?.getAnimations?.().forEach((a) => a.cancel())
    if (mobile && fromRow && who?.id === u.id) {
      const finish = () => {
        if (!profile?.isConnected || profile.dataset.user !== String(u.id))
          return
        patch({ collapsed: true })
        root.current
          ?.querySelector<HTMLButtonElement>('.row[aria-expanded=true]')
          ?.focus({ preventScroll: true })
      }
      if (reduced() || !profile?.animate) finish()
      else
        profile.animate(
          [
            {
              height: profile.offsetHeight + 'px',
              opacity: 1,
              overflow: 'hidden',
            },
            { height: '0px', opacity: 0, overflow: 'hidden' },
          ],
          { duration: 235, easing: 'cubic-bezier(.2,.72,.2,1)' },
        ).onfinish = finish
      return
    }
    direction(i < index ? -1 : 1)
    if (mobile)
      anchor.current =
        root.current?.querySelector('#profile')?.getBoundingClientRect().top ??
        -1
    patch({ id: u.id, page: Math.floor(i / size), collapsed: false })
  }
  function keyboard(e: KeyboardEvent) {
    if (batch || busy || review || !['ArrowDown', 'ArrowUp'].includes(e.key))
      return
    e.preventDefault()
    pick(index + (e.key === 'ArrowDown' ? 1 : -1))
    requestAnimationFrame(() =>
      root.current
        ?.querySelector<HTMLButtonElement>('.row[aria-expanded=true]')
        ?.focus({ preventScroll: mobile }),
    )
  }
  function toggle(id: number) {
    select((prev) =>
      prev?.includes(id) ? prev.filter((v) => v !== id) : [...(prev ?? []), id],
    )
  }
  function close() {
    display(undefined)
    ask(undefined)
    warn('')
  }
  function showMember(id: number) {
    save((v) => ({ ...v, members: { ...empty, desc: true, id } }))
    if (mobile) anchor.current = -1
    navigate('/admin/members')
  }
  async function run(
    action: Intent | 'accept',
    targets: AdminUser[],
    role: AssignableRole = 'MEMBER',
  ) {
    if (busy || !targets.length) return
    const u = targets[0]
    lock(true)
    warn('')
    tell(undefined)
    const controller = scope.current
    if (!controller) {
      lock(false)
      return
    }
    const active = () =>
      !controller.signal.aborted && getSession()?.user.id === actor.id
    let refresh = true
    try {
      if (action === 'reset') {
        refresh = false
        const temp = await resetMemberPassword(u.id)
        if (active()) display(temp.temporaryPassword)
        return
      }
      if (action === 'change') {
        await changeUserRole(u.id, role)
        if (active())
          tell({
            text:
              u.name + ' 님의 역할을 ' + ROLE_LABEL[role] + '으로 변경했어요.',
          })
      } else if (action === 'reject') {
        await rejectUser(u.id)
        if (active()) tell({ text: u.name + ' 님의 가입을 거절했습니다.' })
      } else if (action === 'accept') {
        await approveUser(u.id)
        if (!active()) return
        issue(true)
        if (!reduced() && typeof Element.prototype.animate === 'function')
          await new Promise((resolve) => setTimeout(resolve, 790))
        if (active())
          tell({
            text: u.name + ' 님을 동아리원으로 승인했습니다.',
            member: u.id,
          })
      } else {
        close()
        const done: number[] = []
        const failed: AdminUser[] = []
        for (const target of targets) {
          if (!active()) break
          try {
            await approveUser(target.id)
            done.push(target.id)
          } catch (error) {
            failed.push(target)
            if (
              !(error instanceof ApiError) ||
              ![404, 409].includes(error.status)
            )
              break
          }
        }
        if (!active()) return
        const skipped = targets.length - done.length - failed.length
        if (failed.length) {
          select(targets.filter((t) => !done.includes(t.id)).map((t) => t.id))
          tell({
            failed: true,
            text:
              done.length +
              '명 승인 · ' +
              failed.length +
              '명 처리 미확인 · ' +
              skipped +
              '명 미시도. 새로 받은 대기 명단을 확인해 주세요. 처리 미확인 ' +
              failed.map((t) => t.email).join(', '),
          })
        } else {
          select(null)
          filter({ q: '' })
          tell({ text: done.length + '명을 승인했어요.', member: done[0] })
        }
      }
      if (active()) close()
    } catch (error) {
      const message =
        action === 'change' && error instanceof ApiError && error.status === 409
          ? '마지막 관리자이거나 역할이 이미 변경되었습니다.'
          : actionFailureOf(
              error,
              action === 'reject'
                ? '거절'
                : action === 'change'
                  ? '변경'
                  : action === 'reset'
                    ? '초기화'
                    : '승인',
            )
      if (active()) {
        if (action === 'reset') warn(message)
        else {
          close()
          tell({ failed: true, text: message })
        }
      }
    } finally {
      if (refresh && active()) {
        try {
          const rows = await adminDirectory(pending, controller.signal)
          if (active()) {
            load({ mode, rows })
            if (pending && !rows.length) select(null)
            if (pending && !rows.some((v) => v.id === u.id) && !batch)
              patch({ id: items[index + 1]?.id ?? items[index - 1]?.id })
          }
        } catch {
          if (active()) load({ mode, rows: [], error: true })
        }
      }
      issue(false)
      lock(false)
    }
  }

  const detail = who ? (
    <MemberDetails
      key="profile"
      user={who}
      actor={actor}
      index={index}
      count={items.length}
      dir={dir}
      step={(d) => pick(index + d)}
      issued={issued}
      working={busy}
      accept={() => void run('accept', [who])}
      open={(action) => ask({ action, targets: [who] })}
      notify={(text) => tell({ text })}
    />
  ) : null
  const matching = !!view.q || !!view.filter
  return (
    <div ref={root} className={s.page}>
      <div
        className={'wrap' + (batch ? ' selecting' : '')}
        data-mode={mode}
        aria-busy={busy}
      >
        <div className="mast">
          <h1 className="sr">동아리 회원 운영</h1>
          <div className="sections" inert={busy}>
            <Link
              id="joins"
              to="/admin/approvals"
              aria-current={pending ? 'page' : undefined}
            >
              가입 승인<sup>{data && !data.error ? count : ''}</sup>
            </Link>
            <Link
              id="directory"
              to="/admin/members"
              aria-current={!pending ? 'page' : undefined}
            >
              회원 관리
            </Link>
            <i ref={bar} />
          </div>
          <label className="search">
            <svg viewBox="0 0 24 24" aria-hidden>
              <circle cx="10" cy="10" r="7.5" />
              <path d="M16 16l6 6" />
            </svg>
            <input
              type="search"
              id="query"
              disabled={busy}
              value={view.q}
              onChange={(e) => filter({ q: e.target.value })}
              placeholder="이름, 이메일 검색"
              aria-label="이름, 이메일 검색"
              autoComplete="off"
            />
            <kbd>/</kbd>
          </label>
        </div>
        {note?.failed && (
          <p className="problem" role="alert">
            {note.text} <button onClick={() => tell(undefined)}>닫기</button>
          </p>
        )}
        {!data ? (
          <p role="status">불러오는 중입니다…</p>
        ) : data.error ? (
          <p className="problem" role="alert">
            목록을 불러오지 못했습니다.{' '}
            <button onClick={() => reload((v) => v + 1)}>다시 시도</button>
          </p>
        ) : (
          <div className="desk" key={mode}>
            <section aria-label="회원 목록">
              <div className="tools">
                <div
                  id="filters"
                  role="group"
                  aria-label={pending ? '승인 대기 인원' : '역할 필터'}
                >
                  {pending ? (
                    <strong>
                      {view.q ? '검색 결과' : '승인 대기'} {items.length}명
                    </strong>
                  ) : (
                    [null, ...roles].map((r) => (
                      <button
                        key={r ?? 'all'}
                        disabled={busy}
                        aria-pressed={r === view.filter}
                        onClick={() => filter({ filter: r })}
                      >
                        {r ? ROLE_LABEL[r] : '전체'}
                      </button>
                    ))
                  )}
                </div>
                {pending && count > 0 && (
                  <button
                    disabled={busy}
                    id="batch"
                    aria-pressed={batch}
                    onClick={() => {
                      select(batch ? null : [])
                      tell(undefined)
                    }}
                  >
                    {batch ? '선택 취소' : '일괄 승인'}
                  </button>
                )}
                <button
                  disabled={busy}
                  id="order"
                  className={view.desc ? 'desc' : ''}
                  onClick={() => filter({ desc: !view.desc })}
                >
                  {view.desc ? '최신순' : '오래된순'}
                  <Icon path="M6 5h8M6 10h5M6 15h2M18 4v16m-4-4 4 4 4-4" />
                </button>
              </div>
              {batch && (
                <div id="checkbar">
                  <label>
                    <input
                      type="checkbox"
                      id="all"
                      ref={all}
                      disabled={busy || !items.length}
                      checked={!!items.length && shown === items.length}
                      onChange={(e) =>
                        select(
                          e.target.checked
                            ? [
                                ...new Set([
                                  ...picked,
                                  ...items.map((v) => v.id),
                                ]),
                              ]
                            : picked.filter(
                                (id) => !items.some((v) => v.id === id),
                              ),
                        )
                      }
                    />
                    <span>{view.q ? '검색 결과 전체 선택' : '전체 선택'}</span>
                  </label>
                  <button
                    id="clear"
                    disabled={!selected.length || busy}
                    onClick={() => select([])}
                  >
                    선택 해제
                  </button>
                </div>
              )}
              <div className="columns" id="headings" aria-hidden>
                <span>이름</span>
                <span>이메일</span>
                <span>{pending ? '신청일' : '역할'}</span>
              </div>
              <div ref={rows} id="rows" onKeyDown={keyboard}>
                {items
                  .slice(page * size, page * size + size)
                  .flatMap((u, i) => {
                    const active = who?.id === u.id
                    return [
                      <div key={u.id} className="item">
                        <button
                          disabled={busy}
                          className="row columns"
                          data-id={u.id}
                          aria-expanded={batch ? undefined : active}
                          aria-controls={active ? 'profile' : undefined}
                          aria-pressed={
                            batch ? picked.includes(u.id) : undefined
                          }
                          onClick={() =>
                            batch ? toggle(u.id) : pick(page * size + i, true)
                          }
                        >
                          <span className="name">
                            {u.name}
                            {u.id === actor.id ? ' (나)' : ''}
                          </span>
                          <span className="email">{u.email}</span>
                          <span className="date">
                            {pending
                              ? dateLabel(u.createdAt).replaceAll('-', '. ')
                              : ROLE_LABEL[u.role]}
                          </span>
                          <Icon path="M4 12h16m-6-6 6 6-6 6" />
                        </button>
                      </div>,
                      active && mobile ? detail : null,
                    ]
                  })}
              </div>
              {!items.length && (
                <div id="empty">
                  <h2>
                    {matching
                      ? '조건에 맞는 회원이 없어요.'
                      : pending
                        ? '승인 대기 중인 회원이 없습니다.'
                        : '회원이 없습니다.'}
                  </h2>
                  <button
                    id="recover"
                    onClick={() =>
                      matching
                        ? filter({ q: '', filter: null })
                        : navigate('/admin/members')
                    }
                  >
                    {matching ? '검색 조건 지우기' : '회원 관리 보기'}
                  </button>
                </div>
              )}
              {pages > 1 && (
                <nav id="pages" aria-label="페이지">
                  {Array.from({ length: pages }, (_, i) => (
                    <button
                      disabled={busy}
                      key={i}
                      aria-current={page === i ? 'page' : undefined}
                      onClick={() => {
                        patch({
                          id: items[i * size].id,
                          page: i,
                          collapsed: false,
                        })
                        root.current
                          ?.querySelector('.tools')
                          ?.scrollIntoView?.({ block: 'start' })
                      }}
                    >
                      {i + 1}
                    </button>
                  ))}
                </nav>
              )}
            </section>
            <div id="slot" onKeyDown={keyboard}>
              {batch ? (
                <section id="basket">
                  <h2>
                    승인할 회원 <span>{selected.length}명</span>
                  </h2>
                  <Names
                    users={selected}
                    remove={(id) => {
                      if (!busy) toggle(id)
                    }}
                  />
                  <button
                    id="review"
                    className="primary"
                    disabled={!selected.length || busy}
                    onClick={() => ask({ action: 'batch', targets: selected })}
                  >
                    {busy
                      ? '승인 처리 중…'
                      : selected.length
                        ? selected.length +
                          '명 승인 검토' +
                          (outside ? ' · 검색 밖 ' + outside + '명 포함' : '')
                        : '승인할 회원을 선택하세요'}
                  </button>
                </section>
              ) : !mobile ? (
                detail
              ) : null}
            </div>
          </div>
        )}
      </div>
      {note && !note.failed && (
        <div id="notice" role="status">
          <span>{note.text}</span>
          {note.member !== undefined && (
            <button disabled={busy} onClick={() => showMember(note.member!)}>
              회원 보기
            </button>
          )}
        </div>
      )}
      {review && (
        <Review
          {...review}
          self={review.targets[0].id === actor.id}
          last={
            review.targets[0].role === 'ADMIN' &&
            users.filter((u) => u.role === 'ADMIN').length === 1
          }
          busy={busy}
          close={close}
          submit={(role) => void run(review.action, review.targets, role)}
          result={result}
          error={problem}
        />
      )}
    </div>
  )
}

function actionFailureOf(caught: unknown, what: string): string {
  if (!(caught instanceof ApiError)) {
    return `${what}하지 못했습니다. 잠시 후 다시 시도해 주세요.`
  }
  if (caught.status === 404) {
    return '그 회원을 찾을 수 없습니다. 이미 처리되었거나 탈퇴했습니다.'
  }
  if (caught.status === 409) {
    return '이미 처리된 회원입니다. 목록을 새로 받았습니다.'
  }
  if (caught.status === 403) {
    return `${what}할 권한이 없습니다.`
  }
  return `${what}하지 못했습니다. 잠시 후 다시 시도해 주세요.`
}
