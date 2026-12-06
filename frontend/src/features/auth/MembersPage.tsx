/*
 * 회원 관리와 역할 변경 화면 (#48, docs/spec/auth/USER-STORIES.md 4절).
 *
 * 목록은 운영진 이상이 보고 **역할 변경은 관리자만 한다** (디자인 시스템 7절, 4-2-10, 4-2-13).
 * 서버도 같다. `/api/v1/admin/**`는 운영진 이상이고 역할 변경만 관리자다 (SecurityConfig).
 *
 * 역할로 버튼을 감추는 것은 화면 편의일 뿐이다. 권한 검사는 서버가 한다
 * (frontend/AGENTS.md "코드 규칙").
 */
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ConfirmModal } from '../../components/ConfirmModal'
import { ApiError } from '../../lib/api'
import { useAuth } from '../../lib/useAuth'
import s from './admin.module.css'
import {
  changeUserRole,
  fetchAdminUsers,
  resyncSession,
  type AdminUser,
  type AssignableRole,
} from './api'
import { canChangeRole, canManageSignups } from './permissions'
import type { AuthUser } from '../../lib/session'

/**
 * 역할의 한국어 이름.
 *
 * <p>#194가 같은 표를 `components/roleLabel.ts`로 올린다. 그 PR이 머지되면 여기서 지우고
 * 가져다 쓴다. 지금 같이 만들면 두 브랜치가 같은 파일을 새로 추가해 충돌한다.
 */
const ROLE_LABEL: Record<AuthUser['role'], string> = {
  PENDING: '승인 대기',
  MEMBER: '동아리원',
  STAFF: '운영진',
  ADMIN: '관리자',
}

/** 줄 수 있는 역할. `PENDING`은 없다. 승인은 가입 승인 API로만 한다 (4-2-13). */
const ASSIGNABLE: AssignableRole[] = ['MEMBER', 'STAFF', 'ADMIN']

/** 역할로 걸러 보는 단추. `null`은 전체다 (4-2-10의 `role` 쿼리). */
const FILTERS: { value: AuthUser['role'] | null; label: string }[] = [
  { value: null, label: '전체' },
  { value: 'MEMBER', label: '동아리원' },
  { value: 'STAFF', label: '운영진' },
  { value: 'ADMIN', label: '관리자' },
  { value: 'PENDING', label: '승인 대기' },
]

export function MembersPage() {
  const { session, restoring } = useAuth()
  const canRead = canManageSignups(session?.user ?? null)
  const canWrite = canChangeRole(session?.user ?? null)
  const myId = session?.user.id ?? null

  const [filter, setFilter] = useState<AuthUser['role'] | null>(null)
  const [page, setPage] = useState(1)
  // 역할을 바꾼 뒤 목록을 다시 받으려고 센다. page만 키로 쓰면 같은 페이지를 다시 받지 못한다.
  const [attempt, setAttempt] = useState(0)
  const key = `${filter ?? 'ALL'}:${page}:${attempt}`

  // "받는 중"을 상태로 들고 있지 않는다. 받아 둔 것이 지금 필요한 것인지 그릴 때 따진다.
  // 효과 안에서 setState로 loading을 세우면 oxlint react(set-state-in-effect)가 막는다.
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const current = loaded !== null && loaded.key === key ? loaded : null

  /** 줄마다 고른 역할. 안 고른 줄은 지금 역할 그대로다. */
  const [draft, setDraft] = useState<Record<number, AssignableRole>>({})
  const [note, setNote] = useState<Note | null>(null)
  const [working, setWorking] = useState<number | null>(null)
  /** 내 역할을 바꾸기 전에 확인받는다. */
  const [asking, setAsking] = useState<Ask | null>(null)

  useEffect(() => {
    if (!canRead) return
    let alive = true
    fetchAdminUsers(filter, page - 1)
      .then((result) => {
        if (!alive) return
        setLoaded({ key, content: result.content, total: result.totalPages })
        // 목록이 바뀌면 고르던 값을 버린다. 남겨 두면 다른 사람에게 그 역할이 붙는다.
        setDraft({})
      })
      .catch(() => {
        if (alive) setLoaded({ key, content: null, total: 0 })
      })
    return () => {
      alive = false
    }
  }, [canRead, filter, key, page])

  function reload() {
    setAttempt((it) => it + 1)
  }

  async function onChange(user: AdminUser, role: AssignableRole) {
    setAsking(null)
    setNote(null)
    setWorking(user.id)
    try {
      await changeUserRole(user.id, role)
      if (user.id === myId) {
        // 내 역할이 바뀌면 서버는 다음 요청부터 새 역할로 본다. 화면의 세션도 맞춰 둬야
        // 쓸 수 없는 버튼이 남지 않는다.
        await resyncSession()
        setNote({
          kind: 'done',
          text: `내 역할을 ${ROLE_LABEL[role]}(으)로 바꿨습니다.`,
        })
      } else {
        setNote({
          kind: 'done',
          text: `${user.name} 님을 ${ROLE_LABEL[role]}(으)로 바꿨습니다.`,
        })
      }
    } catch (caught) {
      setNote({ kind: 'failed', text: changeFailureOf(caught) })
    } finally {
      setWorking(null)
      // 성공이든 실패든 다시 받는다. 실패가 경합이면 목록이 이미 틀렸다.
      reload()
    }
  }

  // 복구가 끝나기 전에는 로그인 여부를 단정하지 않는다. 안내가 깜빡이는 것을 막는다.
  if (restoring) {
    return (
      <div className={s.page}>
        <p className={s.loading}>불러오는 중입니다…</p>
      </div>
    )
  }

  if (!canRead) {
    return (
      <div className={s.page}>
        <Head canWrite={false} />
        <p className={s.alert} role="alert">
          운영진만 볼 수 있는 화면입니다.{' '}
          {session === null ? (
            <Link to="/login">로그인하러 가기</Link>
          ) : (
            '권한이 필요하면 운영진에게 요청해 주세요.'
          )}
        </p>
      </div>
    )
  }

  return (
    <div className={s.page}>
      <Head canWrite={canWrite} />

      <nav className={s.filters} aria-label="역할로 보기">
        {FILTERS.map((it) => (
          <button
            className={it.value === filter ? s.filterNow : s.filter}
            key={it.label}
            type="button"
            aria-current={it.value === filter ? 'true' : undefined}
            onClick={() => {
              setNote(null)
              setFilter(it.value)
              setPage(1)
            }}
          >
            {it.label}
          </button>
        ))}
      </nav>

      {note !== null && (
        <p
          className={note.kind === 'done' ? s.notice : s.alert}
          role={note.kind === 'done' ? 'status' : 'alert'}
        >
          {note.text}
        </p>
      )}

      {current === null ? (
        <p className={s.loading}>불러오는 중입니다…</p>
      ) : current.content === null ? (
        <p className={s.alert} role="alert">
          목록을 불러오지 못했습니다.{' '}
          <button className={s.inlineButton} type="button" onClick={reload}>
            다시 시도
          </button>
        </p>
      ) : current.content.length === 0 ? (
        // 빈 목록은 표 자리에 muted 글자로 알린다 (6-5).
        <p className={s.empty}>해당하는 회원이 없습니다.</p>
      ) : (
        <>
          <ul className={s.rows}>
            {current.content.map((user) => (
              <li className={s.row} key={user.id}>
                <div className={s.who}>
                  <span className={s.name}>
                    {user.name}
                    {user.id === myId && <span className={s.me}> (나)</span>}
                  </span>
                  <span className={s.email}>{user.email}</span>
                </div>
                {/* 날짜는 mono, muted (5절). */}
                <span className={s.date}>{toDateText(user.createdAt)}</span>
                <RoleCell
                  user={user}
                  canWrite={canWrite}
                  busy={working !== null}
                  picked={draft[user.id] ?? null}
                  onPick={(role) =>
                    setDraft((it) => ({ ...it, [user.id]: role }))
                  }
                  onSubmit={(role) => {
                    // 내 역할을 내리면 이 화면을 쓸 수 없게 된다. 한 번 더 확인한다.
                    if (user.id === myId) setAsking({ user, role })
                    else void onChange(user, role)
                  }}
                />
              </li>
            ))}
          </ul>

          <Pager
            page={page}
            totalPages={current.total}
            onGo={(next) => {
              setNote(null)
              setPage(next)
            }}
          />
        </>
      )}

      <ConfirmModal
        open={asking !== null}
        title="내 역할을 바꾸시겠습니까?"
        message={
          asking === null
            ? ''
            : `내 역할이 ${ROLE_LABEL[asking.role]}(으)로 바뀝니다. 관리자에서 내려가면 이 화면과 역할 변경을 쓸 수 없고, 되돌리려면 다른 관리자에게 부탁해야 합니다.`
        }
        confirmLabel="바꾸기"
        cancelLabel="그만두기"
        onConfirm={() => {
          if (asking !== null) void onChange(asking.user, asking.role)
        }}
        onCancel={() => setAsking(null)}
      />
    </div>
  )
}

type Loaded = {
  key: string
  /** 받지 못했으면 null. */
  content: AdminUser[] | null
  /** 전체 쪽 수. 받지 못했으면 0이다. */
  total: number
}

type Note = { kind: 'done' | 'failed'; text: string }
type Ask = { user: AdminUser; role: AssignableRole }

function Head({ canWrite }: { canWrite: boolean }) {
  return (
    <header className={s.head}>
      {/* 섹션 이름표 (6-7). 이름표만으로 설명하지 않고 아래에 한국어 제목을 둔다. */}
      <p className={s.sectionLabel}>
        <span className={s.dot} aria-hidden="true" />
        MEMBERS
      </p>
      <h1 className={s.title}>회원 관리</h1>
      <p className={s.lead}>
        {canWrite
          ? '동아리원, 운영진, 관리자 중에서 역할을 바꿉니다. 바뀐 권한은 그 사람의 다음 요청부터 적용됩니다.'
          : '역할 변경은 관리자만 할 수 있습니다. 바꿔야 하면 관리자에게 요청해 주세요.'}
      </p>
    </header>
  )
}

/**
 * 한 줄의 역할 칸.
 *
 * <ul>
 *   <li>승인 대기 회원은 역할을 바꿀 수 없다. 승인은 가입 승인 화면에서 한다 (4-2-13 409).
 *   <li>관리자가 아니면 지금 역할만 보여 준다.
 * </ul>
 */
function RoleCell({
  user,
  canWrite,
  busy,
  picked,
  onPick,
  onSubmit,
}: {
  user: AdminUser
  canWrite: boolean
  busy: boolean
  picked: AssignableRole | null
  onPick: (role: AssignableRole) => void
  onSubmit: (role: AssignableRole) => void
}) {
  if (user.role === 'PENDING') {
    return (
      <div className={s.rowActions}>
        <span className={s.roleText}>{ROLE_LABEL.PENDING}</span>
        <Link className={s.button} to="/admin/approvals">
          가입 승인에서 처리
        </Link>
      </div>
    )
  }

  if (!canWrite) {
    return (
      <div className={s.rowActions}>
        <span className={s.roleText}>{ROLE_LABEL[user.role]}</span>
      </div>
    )
  }

  // 지금 역할은 PENDING이 아니므로 줄 수 있는 역할 중 하나다.
  const now = user.role as AssignableRole
  const next = picked ?? now

  return (
    <div className={s.rowActions}>
      <label className={s.srOnly} htmlFor={`role-${user.id}`}>
        {user.name} 님의 역할
      </label>
      <select
        className={s.select}
        id={`role-${user.id}`}
        value={next}
        disabled={busy}
        onChange={(event) => onPick(event.target.value as AssignableRole)}
      >
        {ASSIGNABLE.map((role) => (
          <option key={role} value={role}>
            {ROLE_LABEL[role]}
          </option>
        ))}
      </select>
      <button
        className={s.button}
        type="button"
        // 같은 역할로 보내면 서버가 아무것도 바꾸지 않고 성공을 준다 (4-2-13). 쓸데없는
        // 요청이고 "바꿨습니다" 안내가 거짓이 되므로 화면에서 막는다.
        disabled={busy || next === now}
        onClick={() => onSubmit(next)}
      >
        바꾸기
      </button>
    </div>
  )
}

/** 페이지 번호. 지금 페이지는 lilac 테두리와 글자다 (6-5). */
function Pager({
  page,
  totalPages,
  onGo,
}: {
  page: number
  totalPages: number
  onGo: (page: number) => void
}) {
  if (totalPages <= 1) return null

  return (
    <nav className={s.pager} aria-label="페이지">
      <button
        className={s.pageStep}
        type="button"
        onClick={() => onGo(page - 1)}
        disabled={page <= 1}
      >
        이전
      </button>
      {pageWindow(page, totalPages).map((it) => (
        <button
          className={it === page ? s.pageNowButton : s.pageButton}
          key={it}
          type="button"
          aria-current={it === page ? 'page' : undefined}
          onClick={() => onGo(it)}
        >
          {it}
        </button>
      ))}
      <button
        className={s.pageStep}
        type="button"
        onClick={() => onGo(page + 1)}
        disabled={page >= totalPages}
      >
        다음
      </button>
    </nav>
  )
}

/** 지금 페이지 주변 번호만 보여 준다. 쪽이 많아도 줄이 넘치지 않게 한다. */
function pageWindow(page: number, totalPages: number, span = 5): number[] {
  const half = Math.floor(span / 2)
  let first = Math.max(1, page - half)
  const last = Math.min(totalPages, first + span - 1)
  first = Math.max(1, last - span + 1)
  const out: number[] = []
  for (let it = first; it <= last; it += 1) out.push(it)
  return out
}

function changeFailureOf(caught: unknown): string {
  if (!(caught instanceof ApiError)) {
    return '역할을 바꾸지 못했습니다. 잠시 후 다시 시도해 주세요.'
  }
  if (caught.code === 'AUTH_LAST_ADMIN') {
    return '활성 관리자가 한 명뿐이라 역할을 내릴 수 없습니다. 먼저 다른 사람을 관리자로 올려 주세요.'
  }
  if (caught.code === 'AUTH_TARGET_PENDING') {
    return '승인 대기 회원의 역할은 바꿀 수 없습니다. 가입 승인 화면에서 처리해 주세요.'
  }
  if (caught.code === 'AUTH_ROLE_CHANGE_CONFLICT') {
    return '처리 도중 역할이 바뀌었습니다. 목록을 새로 받았습니다. 다시 시도해 주세요.'
  }
  if (caught.status === 404) {
    return '그 회원을 찾을 수 없습니다. 이미 탈퇴했습니다.'
  }
  if (caught.status === 403) {
    return '역할을 바꿀 권한이 없습니다. 관리자만 바꿀 수 있습니다.'
  }
  return '역할을 바꾸지 못했습니다. 잠시 후 다시 시도해 주세요.'
}

/**
 * 날짜를 YYYY-MM-DD로 쓴다 (5절).
 *
 * <p>#192가 같은 함수를 `lib/date.ts`로 올린다. 그 PR이 머지되면 여기서 지우고 가져다 쓴다.
 */
function toDateText(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}
