/*
 * 가입 승인과 거절 화면 (#46, docs/spec/auth/USER-STORIES.md 3절).
 *
 * 운영진이 승인 대기 회원 목록을 보고 승인하거나 거절한다 (4-2-10~12).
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
import { approveUser, fetchAdminUsers, rejectUser, type AdminUser } from './api'
import { canManageSignups } from './permissions'

export function ApprovalsPage() {
  const { session, restoring } = useAuth()
  const allowed = canManageSignups(session?.user ?? null)

  const [page, setPage] = useState(1)
  // 승인이나 거절 뒤에 목록을 다시 받으려고 센다. page만 키로 쓰면 같은 페이지를 다시 받지 못한다.
  const [attempt, setAttempt] = useState(0)
  const key = `${page}:${attempt}`

  // "받는 중"을 상태로 들고 있지 않는다. 받아 둔 것이 지금 필요한 것인지 그릴 때 따진다.
  // 효과 안에서 setState로 loading을 세우면 oxlint react(set-state-in-effect)가 막는다.
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const current = loaded !== null && loaded.key === key ? loaded : null

  /** 방금 한 일의 결과. 목록을 다시 받아도 남아 있어야 해서 따로 둔다. */
  const [note, setNote] = useState<Note | null>(null)
  /** 지금 처리 중인 회원. 그 줄의 버튼만 잠근다. */
  const [working, setWorking] = useState<number | null>(null)
  /** 거절하기 전에 확인받는 회원. */
  const [rejecting, setRejecting] = useState<AdminUser | null>(null)

  useEffect(() => {
    if (!allowed) return
    let alive = true
    fetchAdminUsers('PENDING', page - 1)
      .then((result) => {
        if (alive)
          setLoaded({ key, content: result.content, total: result.totalPages })
      })
      .catch(() => {
        if (alive) setLoaded({ key, content: null, total: 0 })
      })
    return () => {
      alive = false
    }
  }, [allowed, key, page])

  function reload() {
    setAttempt((it) => it + 1)
  }

  async function onApprove(user: AdminUser) {
    setNote(null)
    setWorking(user.id)
    try {
      await approveUser(user.id)
      setNote({
        kind: 'done',
        text: `${user.name} 님을 동아리원으로 승인했습니다.`,
      })
    } catch (caught) {
      setNote({ kind: 'failed', text: actionFailureOf(caught, '승인') })
    } finally {
      setWorking(null)
      // 성공이든 실패든 다시 받는다. 실패가 "이미 처리됨"이면 목록이 이미 틀렸다.
      reload()
    }
  }

  async function onReject(user: AdminUser) {
    setRejecting(null)
    setNote(null)
    setWorking(user.id)
    try {
      await rejectUser(user.id)
      setNote({ kind: 'done', text: `${user.name} 님의 가입을 거절했습니다.` })
    } catch (caught) {
      setNote({ kind: 'failed', text: actionFailureOf(caught, '거절') })
    } finally {
      setWorking(null)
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

  if (!allowed) {
    return (
      <div className={s.page}>
        <Head />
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
      <Head />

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
        <p className={s.empty}>승인 대기 중인 회원이 없습니다.</p>
      ) : (
        <>
          <ul className={s.rows}>
            {current.content.map((user) => (
              <li className={s.row} key={user.id}>
                <div className={s.who}>
                  <span className={s.name}>{user.name}</span>
                  <span className={s.email}>{user.email}</span>
                </div>
                {/* 날짜는 mono, muted (5절). */}
                <span className={s.date}>{toDateText(user.createdAt)}</span>
                <div className={s.rowActions}>
                  <button
                    className={s.button}
                    type="button"
                    onClick={() => onApprove(user)}
                    disabled={working !== null}
                  >
                    승인
                  </button>
                  {/* 위험 버튼은 누른 뒤 한 번 더 확인한다 (6-1). 계정을 지우는 일이다. */}
                  <button
                    className={s.danger}
                    type="button"
                    onClick={() => setRejecting(user)}
                    disabled={working !== null}
                  >
                    거절
                  </button>
                </div>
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
        open={rejecting !== null}
        title="가입을 거절하시겠습니까?"
        message={
          rejecting === null
            ? ''
            : `${rejecting.name} 님의 계정이 지워집니다. 같은 이메일로 다시 가입할 수 있습니다.`
        }
        confirmLabel="거절하기"
        cancelLabel="그만두기"
        onConfirm={() => {
          if (rejecting !== null) void onReject(rejecting)
        }}
        onCancel={() => setRejecting(null)}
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

function Head() {
  return (
    <header className={s.head}>
      {/* 섹션 이름표 (6-7). 이름표만으로 설명하지 않고 아래에 한국어 제목을 둔다. */}
      <p className={s.sectionLabel}>
        <span className={s.dot} aria-hidden="true" />
        APPROVALS
      </p>
      <h1 className={s.title}>가입 승인</h1>
      <p className={s.lead}>
        승인하면 동아리원이 됩니다. 거절하면 계정이 지워지고 같은 이메일로 다시
        가입할 수 있습니다.
      </p>
    </header>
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

/**
 * 날짜를 YYYY-MM-DD로 쓴다 (5절).
 *
 * <p>#192가 같은 함수를 `lib/date.ts`로 올린다. 그 PR이 머지되면 여기서 지우고 가져다 쓴다.
 * 지금 같이 만들면 두 브랜치가 같은 파일을 새로 추가해 충돌한다.
 */
function toDateText(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}
