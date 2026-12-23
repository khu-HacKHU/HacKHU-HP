import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ROLE_LABEL } from '../../components/roleLabel'
import { useAuth } from '../../lib/useAuth'
import { fetchMyInfo, type MyInfo } from './api'
import { AccountActions } from './AccountActions'
import { MemberCard } from './MemberCard'
import s from './ProfilePage.module.css'

const dateFormat = new Intl.DateTimeFormat('ko-KR', {
  dateStyle: 'long',
  timeZone: 'Asia/Seoul',
})

export function ProfilePage() {
  const { session, restoring } = useAuth()
  if (restoring) return null
  if (!session)
    return (
      <section className={s.message}>
        <h1>내 정보</h1>
        <p>로그인하면 회원증과 계정 정보를 확인할 수 있어요.</p>
        <Link to="/login">로그인하기</Link>
      </section>
    )
  // 내 정보 링크·직접 진입 대비
  if (session.user.mustChangePassword)
    return <RequiredChange email={session.user.email} />
  return <ProfileDetails key={session.user.id} id={session.user.id} />
}

function RequiredChange({ email }: { email: string }) {
  const navigate = useNavigate()
  return (
    <div className={s.page}>
      <h1>비밀번호 변경</h1>
      <section>
        <p>로그인에 사용한 비밀번호를 입력하고 새 비밀번호를 설정해 주세요.</p>
        <AccountActions
          email={email}
          required
          onChanged={() => navigate('/me', { replace: true })}
        />
      </section>
    </div>
  )
}

function ProfileDetails({ id }: { id: number }) {
  const [profile, setProfile] = useState<MyInfo | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    let active = true
    fetchMyInfo()
      .then((data) => {
        if (!active) return
        if (data.id === id) setProfile(data)
        else setFailed(true)
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
    }
  }, [id, attempt])
  const [flipped, setFlipped] = useState(false)
  if (!profile)
    return (
      <section className={s.message}>
        <h1>내 정보</h1>
        {failed ? (
          <>
            <p role="alert">내 정보를 불러오지 못했습니다.</p>
            <button
              onClick={() => {
                setFailed(false)
                retry(attempt + 1)
              }}
            >
              다시 시도
            </button>
          </>
        ) : (
          <p role="status">내 정보를 불러오는 중입니다.</p>
        )}
      </section>
    )
  const { role, name, email, createdAt } = profile
  return (
    <div className={s.page}>
      <MemberCard
        name={name}
        role={role}
        flipped={flipped}
        setFlipped={setFlipped}
      />
      <section>
        <h1>내 정보</h1>
        <dl>
          <div>
            <dt>이름</dt>
            <dd>{name}</dd>
          </div>
          <div>
            <dt>이메일</dt>
            <Email address={email} />
          </div>
          <div>
            <dt>역할</dt>
            <dd>{ROLE_LABEL[role]}</dd>
          </div>
          <div>
            <dt>가입일</dt>
            <dd>
              <time dateTime={createdAt}>
                {Number.isNaN(Date.parse(createdAt))
                  ? '-'
                  : dateFormat.format(new Date(createdAt))}
              </time>
            </dd>
          </div>
        </dl>
        <AccountActions
          admin={role === 'ADMIN'}
          email={email}
          onChanged={() => setFlipped(false)}
        />
      </section>
    </div>
  )
}

function Email({ address }: { address: string }) {
  const [note, setNote] = useState('')
  const value = useRef<HTMLSpanElement>(null)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  async function copy() {
    try {
      await navigator.clipboard.writeText(address)
      setNote('복사했어요')
    } catch {
      if (!value.current) return
      const range = document.createRange()
      range.selectNodeContents(value.current)
      const selection = window.getSelection()
      selection?.removeAllRanges()
      selection?.addRange(range)
      setNote('선택한 주소를 복사해 주세요')
    }
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setNote(''), 2000)
  }
  return (
    <dd>
      <span ref={value}>{address}</span>
      <button className={s.copy} aria-label="이메일 복사" onClick={copy}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          {note === '복사했어요' ? (
            <path d="M4 12l5 5L20 6" />
          ) : (
            <>
              <rect x="8" y="8" width="12" height="13" rx="2" />
              <path d="M15 5V3H3v13h2" />
            </>
          )}
        </svg>
      </button>
      <span role="status" className={s.note}>
        {note}
      </span>
    </dd>
  )
}
