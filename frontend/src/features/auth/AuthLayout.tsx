import '../../styles/access.css'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { createHood } from './hood'
import s from './AuthForm.module.css'

export function AuthLayout({
  signup = false,
  complete = false,
  children,
}: {
  signup?: boolean
  complete?: boolean
  children: ReactNode
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const hood = useRef<ReturnType<typeof createHood>>(undefined)
  useEffect(() => {
    if (
      !canvas.current ||
      typeof ResizeObserver === 'undefined' ||
      typeof matchMedia === 'undefined'
    )
      return
    hood.current = createHood(canvas.current)
    return () => {
      hood.current?.dispose()
      hood.current = undefined
    }
  }, [])
  useEffect(() => {
    hood.current?.update(signup, complete)
  }, [signup, complete])
  return (
    <div
      className={s.page}
      data-login-success={complete && !signup ? '' : undefined}
      onFocusCapture={(e) =>
        hood.current?.focus(
          e.target instanceof HTMLInputElement
            ? e.target.autocomplete.includes('password')
              ? 3
              : e.target.name === 'name'
                ? 2
                : 1
            : 0,
        )
      }
      onBlurCapture={() => hood.current?.focus(0)}
    >
      <canvas ref={canvas} className={s.hood} aria-hidden="true" />
      <section
        className={s.card}
        key={complete ? 'done' : 'form'}
        data-enter=""
      >
        {!complete && (
          <div className={s.headline}>
            <h1 className={s.title}>{signup ? '회원가입' : '로그인'}</h1>
            <Link to={signup ? '/login' : '/signup'}>
              {signup ? '로그인' : '회원가입'}
              <span aria-hidden="true">↗</span>
            </Link>
          </div>
        )}
        {children}
      </section>
    </div>
  )
}

type FieldProps = {
  email?: string
  name: 'email' | 'name' | 'password'
  value: string
  onChange: (value: string) => void
  signup?: boolean
  reason?: string | null
  errorId?: string
}
export function Field({
  email,
  name,
  value,
  onChange,
  signup,
  reason,
  errorId,
}: FieldProps) {
  const id = useId(),
    input = useRef<HTMLInputElement>(null)
  const [visible, setVisible] = useState(false)
  const [hint, setHint] = useState('')
  function check(input: HTMLInputElement) {
    if (!value) return ''
    if (input.validity.typeMismatch) return '이메일 형식을 확인해 주세요.'
    const length = Array.from(value).length
    if (name === 'name' && length > 30)
      return '이름은 30자 이내로 입력해 주세요.'
    if (signup && name === 'password') {
      if (length < 10 || length > 64)
        return '비밀번호는 10~64자로 입력해 주세요.'
      if (new TextEncoder().encode(value).length > 72)
        return '비밀번호가 너무 깁니다. 한글이나 기호를 줄여 주세요.'
      if (value === email) return '이메일과 다른 비밀번호를 사용해 주세요.'
    }
    return ''
  }
  const message = reason || hint
  const password = name === 'password'
  const label = { email: '이메일', name: '이름', password: '비밀번호' }[name]
  const type =
    password && !visible ? 'password' : name === 'email' ? 'email' : 'text'
  return (
    <div className={s.field}>
      <label htmlFor={id}>{label}</label>
      <div className={s.line}>
        <input
          ref={input}
          className={s.input}
          id={id}
          name={name}
          type={type}
          autoComplete={
            password ? (signup ? 'new-password' : 'current-password') : name
          }
          placeholder={
            name === 'email'
              ? 'name@example.com'
              : name === 'name'
                ? '실명 입력'
                : signup
                  ? '10~64자'
                  : '비밀번호 입력'
          }
          value={value}
          onBlur={(e) => setHint(check(e.currentTarget))}
          onChange={(e) => {
            setHint('')
            onChange(e.target.value)
          }}
          required
          aria-invalid={Boolean(message || (!signup && errorId))}
          aria-describedby={
            [message ? id + '-reason' : null, errorId]
              .filter(Boolean)
              .join(' ') || undefined
          }
        />
        {name === 'email' && value && (
          <button
            type="button"
            aria-label="이메일 지우기"
            onClick={() => {
              setHint('')
              onChange('')
              input.current?.focus()
            }}
          >
            ×
          </button>
        )}
        {name === 'name' && <small>{Array.from(value).length} / 30</small>}
        {password && (
          <button
            type="button"
            aria-label="비밀번호 표시"
            aria-pressed={visible}
            onClick={() => setVisible(!visible)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M2 12 Q12 -3 22 12 Q12 27 2 12Z" />
              <circle cx="12" cy="12" r="3" />
              <path className={s.slash} d="M4 4L20 20" />
            </svg>
          </button>
        )}
      </div>
      {message && (
        <span aria-live="polite" className={s.fieldError} id={id + '-reason'}>
          {message}
        </span>
      )}
    </div>
  )
}

export function Submit({
  enabled,
  busy,
  signup = false,
}: {
  enabled: boolean
  busy: boolean
  signup?: boolean
}) {
  return (
    <button
      className={s.primary}
      type="submit"
      disabled={!enabled}
      aria-busy={busy}
    >
      {signup
        ? busy
          ? '가입하는 중'
          : '가입하기'
        : busy
          ? '로그인하는 중'
          : '로그인'}
      <svg viewBox="0 0 32 20" aria-hidden="true">
        <path d="M1 10H30M21 1L30 10L21 19" />
      </svg>
    </button>
  )
}
