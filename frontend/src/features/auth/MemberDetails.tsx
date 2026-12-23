import { useRef, useLayoutEffect, useState, type CSSProperties } from 'react'
import { ROLE_LABEL } from '../../components/roleLabel'
import type { AuthUser } from '../../lib/session'
import type { AdminUser, AssignableRole } from './api'
import { canChangeRole, canResetPassword } from './permissions'
import signature from './white-hacker.svg'

import { roles, dateLabel, reduced } from './adminModel'
export type Intent = 'reject' | 'change' | 'reset' | 'batch'
export function Icon({ path }: { path: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={path} />
    </svg>
  )
}
const arrow = <Icon path="M4 12h16m-6-6 6 6-6 6" />
function Moving({ value }: { value: string }) {
  const [pair, set] = useState({ current: value, previous: '' })
  // 움직임 줄이기에서는 animationend가 오지 않아 이전 값이 남는다. 처음부터 두지 않는다.
  if (value !== pair.current)
    set({ current: value, previous: reduced() ? '' : pair.current })
  return (
    <span className="moving">
      {pair.previous && (
        <span
          key={'out' + pair.previous}
          className="departing"
          aria-hidden
          onAnimationEnd={() => set((p) => ({ ...p, previous: '' }))}
        >
          {pair.previous}
        </span>
      )}
      <span key={value} className={pair.previous ? 'changing' : ''}>
        {value}
      </span>
    </span>
  )
}
export function MemberDetails({
  user: u,
  actor,
  index,
  count,
  step,
  dir,
  issued,
  working,
  accept,
  open,
  notify,
}: {
  user: AdminUser
  actor: AuthUser
  index: number
  count: number
  step: (delta: number) => void
  dir: number
  issued: boolean
  working: boolean
  accept: () => void
  open: (action: Intent) => void
  notify: (text: string) => void
}) {
  const pending = u.role === 'PENDING'
  const resetButton = canResetPassword(actor, u) && (
    <button
      className="secondary"
      id="issue"
      disabled={working}
      onClick={() => open('reset')}
    >
      비밀번호 초기화
    </button>
  )
  const role = issued ? 'MEMBER' : u.role
  const time = Number.isNaN(Date.parse(u.createdAt))
    ? ''
    : new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Seoul',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(u.createdAt))
  async function copy() {
    try {
      await navigator.clipboard.writeText(u.email)
      notify('이메일을 복사했어요.')
    } catch {
      notify('이메일 주소를 직접 선택해 복사해 주세요.')
    }
  }
  return (
    <aside
      id="profile"
      data-user={u.id}
      aria-label="선택한 회원"
      style={{ '--dy': dir * 0.44 + 'em' } as CSSProperties}
    >
      <div className="summary">
        <b>{pending ? '신청 정보' : '회원 정보'}</b>
        <div className="pager">
          <button
            id="prev"
            aria-label="이전 회원"
            disabled={!index || working}
            onClick={() => step(-1)}
          >
            <Icon path="M15 5l-7 7 7 7" />
          </button>
          <span>
            {index + 1} / {count}
          </span>
          <button
            id="next"
            aria-label="다음 회원"
            disabled={index >= count - 1 || working}
            onClick={() => step(1)}
          >
            <Icon path="M9 5l7 7-7 7" />
          </button>
        </div>
      </div>
      <div
        className={'card ' + (issued ? 'issued' : pending ? 'pending' : '')}
        data-role={roles.findIndex((r) => r === role)}
      >
        <img className="word" src="/hackhu.svg" alt="HacKHU" />
        <img
          className="signature"
          src={signature}
          alt="White Hacker"
          aria-hidden={pending && !issued}
        />
        <strong>
          <Moving value={u.name} />
        </strong>
      </div>
      <dl className="info">
        <div className="detailLine">
          <dt>이메일</dt>
          <dd>
            <Moving value={u.email} />
          </dd>
          <dd className="copyWrap">
            <button id="copy" aria-label="이메일 복사" onClick={copy}>
              <Icon path="M8 8H20V21H8ZM15 5V3H3V16H5" />
            </button>
          </dd>
        </div>
        <div className="detailLine">
          <dt>{pending ? '신청 일시' : '가입일'}</dt>
          <dd>
            <Moving
              value={
                dateLabel(u.createdAt).replaceAll('-', '. ') +
                (pending ? '　' + time : '')
              }
            />
          </dd>
        </div>
        {pending && resetButton && (
          <div className="detailLine">
            <dt>계정</dt>
            <dd>{resetButton}</dd>
          </div>
        )}
        {!pending && (
          <div className="detailLine">
            <dt>역할</dt>
            <dd>
              <Moving value={ROLE_LABEL[u.role]} />
            </dd>
          </div>
        )}
      </dl>
      <div className="actions">
        {pending ? (
          <>
            <button
              className="secondary"
              disabled={working}
              onClick={() => open('reject')}
            >
              거절
            </button>
            <button
              id="accept"
              className="primary"
              disabled={working}
              onClick={accept}
            >
              <Icon path="m5 12 4 4L19 6" />
              {issued ? '승인 완료' : '가입 승인'}
            </button>
          </>
        ) : (
          <>
            {resetButton}
            {canChangeRole(actor) && (
              <button
                className="primary"
                id="role"
                disabled={working}
                onClick={() => open('change')}
              >
                역할 변경 {arrow}
              </button>
            )}
          </>
        )}
      </div>
    </aside>
  )
}

export function Names({
  users,
  remove,
}: {
  users: AdminUser[]
  remove?: (id: number) => void
}) {
  return (
    <div
      id={remove ? 'chosen' : 'reviewList'}
      tabIndex={remove ? undefined : 0}
      aria-label={remove ? undefined : '승인 대상 명단'}
      role={remove ? undefined : 'group'}
    >
      {users.length
        ? users.map((u) => (
            <div key={u.id}>
              <b>{u.name}</b>
              <span>{u.email}</span>
              {remove && (
                <button
                  aria-label={u.name + ' ' + u.email + ' 선택 해제'}
                  onClick={() => remove(u.id)}
                >
                  <Icon path="M6 6L18 18M6 18L18 6" />
                </button>
              )}
            </div>
          ))
        : '왼쪽 명단에서 승인할 회원을 선택하세요.'}
    </div>
  )
}
const help = {
  MEMBER: '회원 게시판과 동아리 자료를 이용할 수 있어요.',
  STAFF:
    '가입 승인과 거절, 승인 대기 회원과 동아리원의 비밀번호 초기화가 가능해요.',
  ADMIN: '역할 변경과 다른 관리자의 비밀번호 초기화까지 가능합니다.',
}
export function Review({
  action,
  targets,
  self,
  last,
  busy,
  close,
  submit,
  result,
  error,
}: {
  action: Intent
  targets: AdminUser[]
  self: boolean
  last: boolean
  busy: boolean
  close: () => void
  submit: (r: AssignableRole) => void
  result?: string
  error: string
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const user = targets[0]
  const [role, setRole] = useState<AssignableRole>(
    user.role === 'PENDING' ? 'MEMBER' : user.role,
  )
  useLayoutEffect(() => {
    const el = dialog.current!
    if (el.showModal) el.showModal()
    else el.setAttribute('open', '')
    return () => el.close?.()
  }, [])
  const batch = action === 'batch',
    change = action === 'change',
    reject = action === 'reject'
  const blocked = change && (role === user.role || last)
  return (
    <dialog
      ref={dialog}
      id={batch ? 'batchDialog' : 'decision'}
      aria-labelledby="admin-title"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <h2 id="admin-title">
        {result
          ? '임시 비밀번호'
          : batch
            ? targets.length + '명을 승인할까요?'
            : change
              ? '역할 변경'
              : reject
                ? '가입을 거절하시겠습니까?'
                : '비밀번호를 초기화할까요?'}
      </h2>
      {batch ? (
        <Names users={targets} />
      ) : (
        <>
          <strong>{user.name}</strong>
          <p id="address">{user.email}</p>
        </>
      )}
      {change && (
        <div id="options">
          {roles.map((r) => (
            <label key={r}>
              <input
                type="radio"
                name="role"
                checked={role === r}
                disabled={busy}
                onChange={() => setRole(r)}
              />
              {ROLE_LABEL[r]}
            </label>
          ))}
        </div>
      )}
      {result && (
        <div id="options">
          <code>{result}</code>
        </div>
      )}
      {change && self && !last && role !== user.role && (
        <p role="status">내 역할을 변경하면 관리자 권한을 잃게 됩니다.</p>
      )}
      <p id="description" aria-live="polite">
        {result
          ? '지금만 표시됩니다. 24시간 안에 한 번만 로그인할 수 있습니다.'
          : batch
            ? '승인하면 동아리원 권한이 부여됩니다.'
            : change
              ? last
                ? '마지막 관리자의 역할은 바꿀 수 없어요.'
                : role === user.role
                  ? '바꿀 역할을 선택해 주세요.'
                  : help[role]
              : reject
                ? user.name +
                  ' 님의 계정이 지워집니다. 같은 이메일로 다시 가입할 수 있습니다.'
                : '현재 비밀번호가 무효화되고 모든 기기에서 로그아웃됩니다.'}
      </p>
      {error && (
        <p className="problem" role="alert">
          {error}
        </p>
      )}
      <div className="actions">
        <button id="cancel" disabled={busy} onClick={close}>
          {result ? '닫기' : batch ? '돌아가기' : '그만두기'}
        </button>
        {!result && (
          <button
            id="confirm"
            className={'primary ' + (reject ? 'danger' : '')}
            disabled={busy || blocked}
            onClick={() => submit(role)}
          >
            {busy
              ? '처리 중'
              : batch
                ? targets.length + '명 가입 승인'
                : reject
                  ? '거절하기'
                  : change
                    ? '변경하기'
                    : '발급하기'}
          </button>
        )}
      </div>
    </dialog>
  )
}
