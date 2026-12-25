import { useId, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { ApiError } from '../../lib/api'
import { changePassword } from './api'
import s from './ProfilePage.module.css'

function errorText(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 409)
      return '회원 역할이 변경되었습니다. 다시 시도해 주세요.'
    if (error.status === 429)
      return error.retryAfterSeconds === null
        ? '요청이 많습니다. 잠시 후 다시 시도해 주세요.'
        : error.retryAfterSeconds + '초 뒤에 다시 시도해 주세요.'
    if (error.status === 400)
      return (
        error.reasonFor('newPassword') ??
        error.reasonFor('currentPassword') ??
        error.reasonFor('password') ??
        '현재 비밀번호를 확인해 주세요.'
      )
  }
  return '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.'
}

function Password({
  next = false,
  value,
  update,
}: {
  next?: boolean
  value: string
  update: (input: string) => void
}) {
  const id = useId()
  const [visible, setVisible] = useState(false)
  const label = next ? '새 비밀번호' : '현재 비밀번호'
  return (
    <>
      <label htmlFor={id}>{label}</label>
      <div className={s.line}>
        <input
          id={id}
          required
          type={visible ? 'text' : 'password'}
          autoComplete={next ? 'new-password' : 'current-password'}
          placeholder={next ? '10~64자' : '현재 비밀번호 입력'}
          value={value}
          onChange={(e) => update(e.target.value)}
        />
        <button
          type="button"
          aria-label={label + (visible ? ' 숨김' : ' 보기')}
          aria-pressed={visible}
          onClick={() => setVisible(!visible)}
        >
          {visible ? '숨김' : '보기'}
        </button>
      </div>
    </>
  )
}

import { useAuth } from '../../lib/useAuth'
import { Navigate } from 'react-router'
export function RequiredChange() {
  const { session, restoring } = useAuth()
  if (restoring) return null
  if (!session) return <Navigate replace to="/login" />
  if (!session.user.mustChangePassword) return <Navigate replace to="/" />
  return <ChangeForm key={session.user.id} email={session.user.email} />
}
function ChangeForm({ email }: { email: string }) {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || !current || !next) return
    if (next === current)
      return setError('현재 비밀번호와 다르게 입력해 주세요.')
    if (next === email) return setError('이메일과 다르게 입력해 주세요.')
    if (Array.from(next).length < 10 || Array.from(next).length > 64)
      return setError('새 비밀번호는 10~64자로 입력해 주세요.')
    if (new TextEncoder().encode(next).length > 72)
      return setError('새 비밀번호는 72바이트 이내로 입력해 주세요.')
    setBusy(true)
    try {
      await changePassword(current, next)
      navigate('/', { replace: true })
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }
  return (
    <div className={s.page}>
      <h1>비밀번호 변경</h1>
      <section>
        <p>로그인에 사용한 비밀번호를 입력하고 새 비밀번호를 설정해 주세요.</p>
        <div id="password-editor" className={s.edit}>
          <div>
            <form
              className={s.change}
              onSubmit={submit}
              onChange={() => setError('')}
            >
              <p className={s.help}>변경하면 다른 기기에서는 로그아웃돼요.</p>
              <fieldset disabled={busy}>
                <Password value={current} update={setCurrent} />
                <Password next value={next} update={setNext} />
                <p className={s.error} role="alert">
                  {error}
                </p>
                <div className={s.actions}>
                  <button
                    className={s.primary}
                    disabled={!current || !next || busy}
                  >
                    {busy ? '변경 중' : '변경하기'}
                  </button>
                </div>
              </fieldset>
            </form>
          </div>
        </div>
      </section>
    </div>
  )
}
