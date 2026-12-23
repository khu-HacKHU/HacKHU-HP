/*
 * 가입 화면 (#26, docs/spec/auth/USER-STORIES.md 1절).
 *
 * 가입은 토큰을 주지 않는다. 성공하면 로그인시키지 않고 승인 대기 안내를 보여 준다 (auth 4-2-3).
 */
import { useId, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../../lib/api'
import { AuthLayout, Field, Submit } from './AuthLayout'
import s from './AuthForm.module.css'
import { signup } from './api'

export function SignupPage() {
  const errorId = useId()

  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<ApiError | Error | null>(null)
  const [sending, setSending] = useState(false)
  const [done, setDone] = useState(false)

  const canSubmit =
    email.trim() !== '' && name.trim() !== '' && password !== '' && !sending

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!canSubmit) return
    setError(null)
    setSending(true)
    try {
      await signup({ email, name, password })
      setPassword('')
      setDone(true)
    } catch (caught) {
      setError(caught instanceof Error ? caught : new Error('알 수 없는 오류'))
      setSending(false)
    }
  }

  if (done) {
    return (
      <AuthLayout signup complete>
        <h1 className={s.title}>가입 신청을 받았습니다</h1>

        <ol className={s.steps}>
          <li className={s.step}>
            <span className={s.stepNumber}>01</span>
            <span>가입 신청</span>
          </li>
          <li className={`${s.step} ${s.stepNow}`}>
            <span className={s.stepNumber}>02</span>
            <span>운영진 승인 대기</span>
          </li>
          <li className={s.step}>
            <span className={s.stepNumber}>03</span>
            <span>동아리원</span>
          </li>
        </ol>

        <p className={s.notice}>
          운영진이 승인하면 동아리원이 됩니다.
          <br />
          승인 전에는 공개된 글만 볼 수 있습니다.
        </p>
        <p className={s.footer}>
          기다리는 동안 <Link to="/login">로그인</Link>해서 상태를 볼 수
          있습니다.
        </p>
      </AuthLayout>
    )
  }

  const apiError = error instanceof ApiError ? error : null
  const summary = error === null ? null : summaryOf(error)

  return (
    <AuthLayout signup>
      <p className={s.lead}>
        홈페이지 가입과 동아리 지원은 별개예요.
        <br />
        운영진이 승인하면 회원 게시판을 이용할 수 있어요.
      </p>
      <form onChange={() => setError(null)} onSubmit={onSubmit} noValidate>
        <div className={s.feedback}>
          <div>
            {summary !== null && (
              <p className={s.alert} id={errorId} role="alert">
                {summary}
              </p>
            )}
          </div>
        </div>

        <Field
          signup
          name="email"
          value={email}
          onChange={setEmail}
          reason={apiError?.reasonFor('email')}
          errorId={summary !== null ? errorId : undefined}
        />
        <Field
          signup
          name="name"
          value={name}
          onChange={setName}
          reason={apiError?.reasonFor('name')}
        />
        <Field
          signup
          email={email}
          name="password"
          value={password}
          onChange={setPassword}
          reason={apiError?.reasonFor('password')}
        />
        <Submit signup enabled={canSubmit} busy={sending} />
      </form>
    </AuthLayout>
  )
}
function summaryOf(error: Error): string {
  if (!(error instanceof ApiError)) {
    return '연결하지 못했습니다. 잠시 후 다시 시도해 주세요.'
  }
  if (error.status === 409) {
    return '이미 가입된 이메일입니다.'
  }
  if (error.status === 429) {
    const seconds = error.retryAfterSeconds
    return seconds === null
      ? '요청이 많습니다. 잠시 후 다시 시도해 주세요.'
      : `요청이 많습니다. ${seconds}초 뒤에 다시 시도해 주세요.`
  }
  if (error.status === 400) {
    return '입력한 내용을 다시 확인해 주세요.'
  }
  return '가입하지 못했습니다. 잠시 후 다시 시도해 주세요.'
}
