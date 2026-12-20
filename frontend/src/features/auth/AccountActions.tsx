import { useId, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { ApiError } from '../../lib/api'
import { changePassword, withdraw } from './profileApi'
import s from './ProfilePage.module.css'

function errorText(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === 'AUTH_LAST_ADMIN')
      return '마지막 관리자는 탈퇴할 수 없습니다. 다른 관리자를 먼저 지정해 주세요.'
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

export function AccountActions({
  email,
  onChanged,
  required = false,
  admin = false,
}: {
  admin?: boolean
  required?: boolean
  email: string
  onChanged: () => void
}) {
  const navigate = useNavigate()
  const dialog = useRef<HTMLDialogElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(required)
  const [busy, setBusy] = useState(false)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState('')
  const [warning, setWarning] = useState('')
  const [notice, setNotice] = useState('')
  const [dialogVersion, setDialogVersion] = useState(0)

  function close() {
    setCurrent('')
    setNext('')
    setError('')
    setOpen(false)
    toggle.current?.focus({ preventScroll: true })
  }
  function reveal() {
    setOpen(true)
    setNotice('')
    if (window.matchMedia?.('(max-width:760px)').matches)
      toggle.current?.scrollIntoView({ block: 'start' })
  }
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
      close()
      onChanged()
      requestAnimationFrame(() =>
        toggle.current?.focus({ preventScroll: true }),
      )
      setNotice('비밀번호를 변경했어요. 다른 기기에서는 로그아웃됐어요.')
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  async function submitWithdrawal(event: FormEvent) {
    event.preventDefault()
    if (!confirmation || busy) return
    setBusy(true)
    try {
      await withdraw(confirmation)
      navigate('/', { replace: true })
    } catch (e) {
      setWarning(errorText(e))
      setBusy(false)
    }
  }
  return (
    <>
      {!required && (
        <button
          ref={toggle}
          className={s.expand}
          aria-expanded={open}
          aria-controls="password-editor"
          onClick={() => (open ? close() : reveal())}
          disabled={busy}
        >
          비밀번호 변경
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 12h16M12 4v16" />
          </svg>
        </button>
      )}
      <div
        id="password-editor"
        className={s.edit}
        inert={!open}
        onTransitionEnd={(e) => {
          if (
            e.target === e.currentTarget &&
            open &&
            window.matchMedia?.('(max-width:760px)').matches &&
            document.activeElement === toggle.current
          )
            toggle.current?.scrollIntoView({ block: 'start' })
        }}
      >
        <div>
          <form
            className={s.change}
            onSubmit={submit}
            onChange={() => setError('')}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && !busy && !required) close()
            }}
          >
            <p className={s.help}>변경하면 다른 기기에서는 로그아웃돼요.</p>
            <fieldset disabled={busy}>
              <Password
                key={String(open)}
                value={current}
                update={setCurrent}
              />
              <Password
                key={'next' + open}
                next
                value={next}
                update={setNext}
              />
              <p className={s.error} role="alert">
                {error}
              </p>
              <div className={s.actions}>
                {!required && (
                  <button type="button" onClick={close}>
                    취소
                  </button>
                )}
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
      <p className={s.result} role="status">
        {notice}
      </p>
      {!required && (
        <div className={s.bottom}>
          <button
            className={s.leave}
            disabled={busy}
            onClick={() => dialog.current?.showModal()}
          >
            회원 탈퇴
          </button>
        </div>
      )}
      <dialog
        ref={dialog}
        className={s.dialog}
        aria-labelledby="withdraw-title"
        aria-describedby="withdraw-warning"
        onCancel={(e) => {
          if (busy) e.preventDefault()
        }}
        onClose={() => {
          setWarning('')
          setConfirmation('')
          setDialogVersion((n) => n + 1)
        }}
      >
        <h2 id="withdraw-title">회원 탈퇴</h2>
        <p id="withdraw-warning" className={s.warning}>
          이름과 이메일이 삭제되며 복구할 수 없어요. 작성한 글과 앨범은 ‘탈퇴한
          회원’으로 남아요.
          {admin && (
            <strong>
              <br />
              관리자가 본인 한 명뿐이면 탈퇴할 수 없어요. 먼저 다른 회원을
              관리자로 지정해 주세요.
            </strong>
          )}
        </p>
        <form
          key={dialogVersion}
          onSubmit={submitWithdrawal}
          onChange={() => setWarning('')}
        >
          <fieldset disabled={busy}>
            <Password value={confirmation} update={setConfirmation} />
            <p className={s.error} role="alert">
              {warning}
            </p>
            <div className={s.actions}>
              <button type="button" onClick={() => dialog.current?.close()}>
                취소
              </button>
              <button className={s.danger} disabled={!confirmation || busy}>
                {busy ? '처리 중' : '탈퇴하기'}
              </button>
            </div>
          </fieldset>
        </form>
      </dialog>
    </>
  )
}
