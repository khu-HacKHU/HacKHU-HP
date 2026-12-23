/*
 * 로그인 화면 (#26, docs/spec/auth/USER-STORIES.md 2절).
 *
 * 실패는 이유를 가리지 않고 같은 안내를 보여 준다. 서버가 이메일 없음과 비밀번호 틀림을
 * 같은 401로 주기 때문이고, 나누어 보여 주면 계정이 있는지 알려 주게 된다 (auth 4-2-4).
 */
import { useEffect, useId, useState, type FormEvent } from 'react'
import { unlockDuration } from './hood'
import { useNavigate } from 'react-router'
import { ApiError } from '../../lib/api'
import { AuthLayout, Field, Submit } from './AuthLayout'
import s from './AuthForm.module.css'
import { login } from './api'

export function LoginPage() {
  const navigate = useNavigate()

  const errorId = useId()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)

  const [complete, setComplete] = useState(false)
  const [pending, setPending] = useState(false)
  useEffect(() => {
    if (!complete) return
    const timer = window.setTimeout(() => navigate('/'), unlockDuration + 140)
    return () => window.clearTimeout(timer)
  }, [complete, navigate])
  const canSubmit = email.trim() !== '' && password !== '' && !sending

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!canSubmit) return
    setError(null)
    setSending(true)
    try {
      const user = await login(email, password)
      // 임시 비밀번호로 로그인하면 비밀번호를 바꿀 때까지 다른 화면을 쓸 수 없다 (auth 4-2-4).
      if (
        user.mustChangePassword ||
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      ) {
        navigate(user.mustChangePassword ? '/password' : '/')
        return
      }
      setPassword('')
      setPending(user.role === 'PENDING')
      setComplete(true)
    } catch (caught) {
      setError(messageOf(caught))
      setSending(false)
    }
  }

  return (
    <AuthLayout complete={complete}>
      {complete ? (
        <div role="status">
          <h1 className={s.title}>로그인 완료</h1>
          <p className={s.lead}>
            {pending ? '승인 대기 중입니다. ' : ''}홈으로 이동합니다.
          </p>
        </div>
      ) : (
        <form onChange={() => setError(null)} onSubmit={onSubmit} noValidate>
          <div className={s.feedback}>
            <div>
              {error !== null && (
                <p className={s.alert} id={errorId} role="alert">
                  {error}
                </p>
              )}
            </div>
          </div>
          <Field
            name="email"
            value={email}
            onChange={setEmail}
            errorId={error !== null ? errorId : undefined}
          />
          <Field
            name="password"
            value={password}
            onChange={setPassword}
            errorId={error !== null ? errorId : undefined}
          />
          <Submit enabled={canSubmit} busy={sending} />
        </form>
      )}
    </AuthLayout>
  )
}
function messageOf(caught: unknown): string {
  if (caught instanceof ApiError) {
    if (caught.status === 429) {
      const seconds = caught.retryAfterSeconds
      return seconds === null
        ? '요청이 많습니다. 잠시 후 다시 시도해 주세요.'
        : `요청이 많습니다. ${seconds}초 뒤에 다시 시도해 주세요.`
    }
    if (caught.status === 400) {
      return '이메일과 비밀번호를 입력해 주세요.'
    }
    // 401을 포함한 나머지. 서버가 왜 실패했는지 알려 주지 않으므로 화면도 나누지 않는다.
    return '이메일 또는 비밀번호가 올바르지 않습니다.'
  }
  return '연결하지 못했습니다. 잠시 후 다시 시도해 주세요.'
}
