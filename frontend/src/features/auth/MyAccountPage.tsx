/*
 * 내 정보 화면 (#50, docs/spec/auth/USER-STORIES.md 5절).
 *
 * 한 화면에서 세 가지를 한다. 내 정보 보기(4-2-7), 비밀번호 변경(4-2-8), 탈퇴(4-2-9).
 *
 * 세 가지를 한 화면에 두는 이유는 전부 "지금 비밀번호를 다시 확인한다"는 같은 규칙을 쓰고,
 * 역할과 이메일을 보면서 바꾸는 일이기 때문이다. 카드로 나눠 쌓는다 (디자인 시스템 6-2).
 *
 * 주요 버튼은 화면에 하나만 둔다 (6-1). 그래서 비밀번호 변경만 주요 버튼이고 탈퇴는 위험
 * 버튼이다.
 */
import { useEffect, useId, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { RoleBadge } from '../../components/RoleBadge'
import { ConfirmModal } from '../../components/ConfirmModal'
import { ApiError } from '../../lib/api'
import { useAuth } from '../../lib/useAuth'
import s from './MyAccount.module.css'
import { changePassword, fetchMyInfo, withdraw, type MyInfo } from './api'

/** 비밀번호 규칙 (auth 5-1-QUALITY-SECURITY.md). 서버의 `@Password`와 같은 값이다. */
const PASSWORD_MIN = 10
const PASSWORD_MAX = 64

export function MyAccountPage() {
  const { session, restoring } = useAuth()

  // 로그인한 사용자가 바뀌면 다시 받는다. 다른 탭에서 계정이 바뀌면 세션도 바뀐다 (4-2-1).
  const userId = session?.user.id ?? null

  // "받는 중"을 상태로 들고 있지 않는다. 받아 둔 것이 지금 필요한 것인지 그릴 때 따진다.
  // 효과 안에서 setState로 loading을 세우면 oxlint react(set-state-in-effect)가 막는다.
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const current = loaded !== null && loaded.userId === userId ? loaded : null

  useEffect(() => {
    if (userId === null) return
    let alive = true
    fetchMyInfo()
      .then((info) => {
        if (alive) setLoaded({ userId, info })
      })
      .catch(() => {
        if (alive) setLoaded({ userId, info: null })
      })
    return () => {
      alive = false
    }
  }, [userId])

  // 복구가 끝나기 전에는 로그인 여부를 단정하지 않는다. 안내가 깜빡이는 것을 막는다.
  if (restoring) {
    return (
      <div className={s.page}>
        <p className={s.loading}>불러오는 중입니다…</p>
      </div>
    )
  }

  if (session === null) {
    return (
      <div className={s.page}>
        <Head />
        <p className={s.alert} role="alert">
          로그인해야 볼 수 있는 화면입니다.{' '}
          <Link to="/login">로그인하러 가기</Link>
        </p>
      </div>
    )
  }

  if (current === null) {
    return (
      <div className={s.page}>
        <Head />
        <p className={s.loading}>불러오는 중입니다…</p>
      </div>
    )
  }

  if (current.info === null) {
    return (
      <div className={s.page}>
        <Head />
        <p className={s.alert} role="alert">
          내 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.
        </p>
      </div>
    )
  }

  return (
    <div className={s.page}>
      <Head />
      <InfoCard info={current.info} />
      <PasswordCard mustChange={current.info.mustChangePassword} />
      <WithdrawalCard role={current.info.role} />
    </div>
  )
}

type Loaded = { userId: number; info: MyInfo | null }

function Head() {
  return (
    <header className={s.head}>
      {/* 섹션 이름표 (6-7). 이름표만으로 설명하지 않고 아래에 한국어 제목을 둔다. */}
      <p className={s.sectionLabel}>
        <span className={s.dot} aria-hidden="true" />
        ACCOUNT
      </p>
      <h1 className={s.title}>내 정보</h1>
    </header>
  )
}

function InfoCard({ info }: { info: MyInfo }) {
  return (
    <section className={s.card}>
      <h2 className={s.cardTitle}>계정</h2>
      <dl className={s.list}>
        <div className={s.row}>
          <dt className={s.key}>이메일</dt>
          <dd className={s.value}>{info.email}</dd>
        </div>
        <div className={s.row}>
          <dt className={s.key}>이름</dt>
          <dd className={s.value}>{info.name}</dd>
        </div>
        <div className={s.row}>
          <dt className={s.key}>역할</dt>
          <dd className={s.value}>
            <RoleBadge role={info.role} />
          </dd>
        </div>
        <div className={s.row}>
          <dt className={s.key}>가입일</dt>
          {/* 날짜는 mono, muted (5절). */}
          <dd className={`${s.value} ${s.date}`}>
            {toDateText(info.createdAt)}
          </dd>
        </div>
      </dl>
      {info.role === 'PENDING' && (
        <p className={s.notice}>
          운영진이 승인하면 동아리원이 됩니다. 승인 전에는 공개된 글만 볼 수
          있습니다.
        </p>
      )}
    </section>
  )
}

function PasswordCard({ mustChange }: { mustChange: boolean }) {
  const currentId = useId()
  const nextId = useId()
  const againId = useId()
  const alertId = useId()

  const [currentPassword, setCurrentPassword] = useState('')
  const [nextPassword, setNextPassword] = useState('')
  const [againPassword, setAgainPassword] = useState('')
  const [error, setError] = useState<Error | null>(null)
  const [sending, setSending] = useState(false)
  const [done, setDone] = useState(false)

  const filled =
    currentPassword !== '' && nextPassword !== '' && againPassword !== ''
  const canSubmit = filled && !sending

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!canSubmit) return

    // 바꾸면 다른 기기의 로그인이 모두 끊기고 새 비밀번호는 가려져 있어 다시 볼 수 없다.
    // 오타로 바꾸면 본인도 못 들어온다. 그래서 서버에 보내기 전에 두 번 입력을 맞춘다.
    if (nextPassword !== againPassword) {
      setError(new MismatchError())
      return
    }

    setError(null)
    setDone(false)
    setSending(true)
    try {
      await changePassword(currentPassword, nextPassword)
      setDone(true)
      setCurrentPassword('')
      setNextPassword('')
      setAgainPassword('')
    } catch (caught) {
      setError(caught instanceof Error ? caught : new Error('알 수 없는 오류'))
    } finally {
      setSending(false)
    }
  }

  const apiError = error instanceof ApiError ? error : null

  // 지금 비밀번호가 틀린 것은 그 입력창 옆에 붙인다. 위쪽 안내 한 줄로만 쓰면 어느 칸을
  // 고쳐야 하는지 알 수 없다 (6-2).
  const currentReason =
    apiError?.code === 'AUTH_WRONG_PASSWORD'
      ? '지금 비밀번호가 올바르지 않습니다.'
      : (apiError?.reasonFor('currentPassword') ?? null)
  const nextReason =
    error instanceof MismatchError
      ? '새 비밀번호와 확인이 다릅니다.'
      : (apiError?.reasonFor('newPassword') ?? null)

  // 항목별 사유를 보여 줬으면 위쪽 안내는 비운다. 같은 이야기를 두 군데 쓰지 않는다.
  const summary =
    error === null || currentReason !== null || nextReason !== null
      ? null
      : passwordSummaryOf(error)

  return (
    <section className={s.card}>
      <h2 className={s.cardTitle}>비밀번호 변경</h2>

      {mustChange && (
        <p className={s.notice}>
          임시 비밀번호로 로그인했습니다. 비밀번호를 바꿔야 다른 기능을 쓸 수
          있습니다.
        </p>
      )}

      <p className={s.lead}>
        바꾸면 다른 기기에서 한 로그인이 모두 끊깁니다. 이 기기는 그대로
        이어집니다.
      </p>

      <form className={s.form} onSubmit={onSubmit} noValidate>
        {summary !== null && (
          <p className={s.alert} id={alertId} role="alert">
            {summary}
          </p>
        )}
        {done && (
          <p className={s.notice} role="status">
            비밀번호를 바꿨습니다.
          </p>
        )}

        <Field
          id={currentId}
          label="지금 비밀번호"
          autoComplete="current-password"
          value={currentPassword}
          onChange={setCurrentPassword}
          reason={currentReason}
          describedBy={summary !== null ? alertId : undefined}
        />
        <Field
          id={nextId}
          label="새 비밀번호"
          autoComplete="new-password"
          value={nextPassword}
          onChange={setNextPassword}
          reason={nextReason}
          hint={`${PASSWORD_MIN}자 이상 ${PASSWORD_MAX}자 이하`}
        />
        <Field
          id={againId}
          label="새 비밀번호 확인"
          autoComplete="new-password"
          value={againPassword}
          onChange={setAgainPassword}
          reason={null}
        />

        <div className={s.actions}>
          <button className={s.primary} type="submit" disabled={!canSubmit}>
            {sending ? '바꾸는 중' : '비밀번호 바꾸기'}
          </button>
        </div>
      </form>
    </section>
  )
}

function WithdrawalCard({ role }: { role: MyInfo['role'] }) {
  const navigate = useNavigate()
  const passwordId = useId()
  const alertId = useId()

  const [asking, setAsking] = useState(false)
  const [password, setPassword] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  const [sending, setSending] = useState(false)

  async function onConfirm() {
    setConfirming(false)
    setError(null)
    setSending(true)
    try {
      await withdraw(password)
      // replace로 보낸다. 아니면 뒤로 가기로 없는 계정의 내 정보 주소에 돌아온다.
      navigate('/', { replace: true })
    } catch (caught) {
      setError(caught instanceof Error ? caught : new Error('알 수 없는 오류'))
      setSending(false)
    }
  }

  const apiError = error instanceof ApiError ? error : null
  const passwordReason =
    apiError?.code === 'AUTH_WRONG_PASSWORD'
      ? '지금 비밀번호가 올바르지 않습니다.'
      : (apiError?.reasonFor('password') ?? null)
  const summary =
    error === null || passwordReason !== null ? null : withdrawSummaryOf(error)

  return (
    <section className={s.card}>
      <h2 className={s.cardTitle}>탈퇴</h2>
      <p className={s.lead}>
        계정을 지웁니다. 되돌릴 수 없습니다. 쓴 글과 앨범은 남고 작성자만
        "탈퇴한 회원"으로 바뀝니다.
      </p>

      {role === 'ADMIN' && (
        <p className={s.notice}>
          활성 관리자가 자기 한 명뿐이면 탈퇴되지 않습니다. 먼저 다른 사람을
          관리자로 올려 주세요.
        </p>
      )}

      {!asking ? (
        <div className={s.actions}>
          <button
            className={s.danger}
            type="button"
            onClick={() => setAsking(true)}
          >
            탈퇴하기
          </button>
        </div>
      ) : (
        <>
          {summary !== null && (
            <p className={s.alert} id={alertId} role="alert">
              {summary}
            </p>
          )}

          {/* 되돌릴 수 없으므로 access 토큰만으로 하지 않고 비밀번호를 다시 받는다 (4-2-9). */}
          <Field
            id={passwordId}
            label="지금 비밀번호"
            autoComplete="current-password"
            value={password}
            onChange={setPassword}
            reason={passwordReason}
            describedBy={summary !== null ? alertId : undefined}
          />

          <div className={s.actions}>
            <button
              className={s.button}
              type="button"
              onClick={() => {
                setAsking(false)
                setPassword('')
                setError(null)
              }}
              disabled={sending}
            >
              그만두기
            </button>
            <button
              className={s.danger}
              type="button"
              onClick={() => setConfirming(true)}
              disabled={password === '' || sending}
            >
              {sending ? '탈퇴하는 중' : '탈퇴하기'}
            </button>
          </div>
        </>
      )}

      {/* 위험 버튼은 누른 뒤 한 번 더 확인한다 (6-1). */}
      <ConfirmModal
        open={confirming}
        title="정말 탈퇴하시겠습니까?"
        message="계정이 지워지고 다시 로그인할 수 없습니다. 되돌릴 수 없습니다."
        confirmLabel="탈퇴하기"
        cancelLabel="그만두기"
        onConfirm={onConfirm}
        onCancel={() => setConfirming(false)}
      />
    </section>
  )
}

/** 새 비밀번호와 확인이 다르다. 서버에 보내지 않고 화면에서 잡는다. */
class MismatchError extends Error {
  constructor() {
    super('새 비밀번호와 확인이 다릅니다.')
    this.name = 'MismatchError'
  }
}

type FieldProps = {
  id: string
  label: string
  autoComplete: string
  value: string
  onChange: (value: string) => void
  reason: string | null
  hint?: string
  describedBy?: string
}

function Field(props: FieldProps) {
  const reasonId = `${props.id}-reason`
  const hintId = `${props.id}-hint`
  const describedBy =
    [
      props.reason !== null ? reasonId : null,
      props.hint !== undefined ? hintId : null,
      props.describedBy ?? null,
    ]
      .filter((it) => it !== null)
      .join(' ') || undefined

  return (
    <div className={s.field}>
      <label className={s.label} htmlFor={props.id}>
        {props.label}
      </label>
      <input
        className={s.input}
        id={props.id}
        name={props.id}
        type="password"
        autoComplete={props.autoComplete}
        value={props.value}
        onChange={(event) => props.onChange(event.target.value)}
        aria-invalid={props.reason !== null}
        aria-describedby={describedBy}
      />
      {props.hint !== undefined && (
        <span className={s.hint} id={hintId}>
          {props.hint}
        </span>
      )}
      {props.reason !== null && (
        <span className={s.fieldError} id={reasonId}>
          {props.reason}
        </span>
      )}
    </div>
  )
}

function passwordSummaryOf(error: Error): string {
  if (!(error instanceof ApiError)) {
    return '연결하지 못했습니다. 잠시 후 다시 시도해 주세요.'
  }
  if (error.status === 429) {
    return retryText(error.retryAfterSeconds)
  }
  if (error.status === 400) {
    return '입력한 내용을 다시 확인해 주세요.'
  }
  return '비밀번호를 바꾸지 못했습니다. 잠시 후 다시 시도해 주세요.'
}

function withdrawSummaryOf(error: Error): string {
  if (!(error instanceof ApiError)) {
    return '연결하지 못했습니다. 잠시 후 다시 시도해 주세요.'
  }
  if (error.code === 'AUTH_LAST_ADMIN') {
    return '활성 관리자가 한 명뿐이라 탈퇴할 수 없습니다. 다른 사람을 관리자로 올린 뒤에 다시 시도해 주세요.'
  }
  if (error.code === 'AUTH_ROLE_CHANGE_CONFLICT') {
    return '처리 도중 역할이 바뀌었습니다. 다시 시도해 주세요.'
  }
  if (error.status === 429) {
    return retryText(error.retryAfterSeconds)
  }
  if (error.status === 400) {
    return '입력한 내용을 다시 확인해 주세요.'
  }
  return '탈퇴하지 못했습니다. 잠시 후 다시 시도해 주세요.'
}

function retryText(seconds: number | null): string {
  return seconds === null
    ? '요청이 많습니다. 잠시 후 다시 시도해 주세요.'
    : `요청이 많습니다. ${seconds}초 뒤에 다시 시도해 주세요.`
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
