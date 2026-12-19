import '../../styles/card.css'
import { useRef, type PointerEvent } from 'react'
import type { AuthUser } from '../../lib/session'
import { ROLE_LABEL } from '../../components/roleLabel'
import signature from './white-hacker.svg'
import s from './ProfilePage.module.css'

type CardProps = Pick<AuthUser, 'name' | 'role'> & {
  flipped: boolean
  setFlipped: (value: boolean) => void
}
export function MemberCard({ name, role, flipped, setFlipped }: CardProps) {
  const approved = role === 'MEMBER' || role === 'STAFF' || role === 'ADMIN'
  const stage = useRef<HTMLDivElement>(null)
  function tilt(event: PointerEvent<HTMLButtonElement>) {
    if (event.pointerType !== 'mouse' || !stage.current) return
    const box = stage.current.getBoundingClientRect()
    const x = (0.5 - (event.clientY - box.top) / box.height) * 9
    const y = ((event.clientX - box.left) / box.width - 0.5) * 12
    event.currentTarget.style.transform =
      'rotateX(' + x + 'deg) rotateY(' + y + 'deg)'
  }
  const toggle = () => setFlipped(!flipped)
  const action = flipped ? '회원증 앞면 보기' : '회원증 뒷면 보기'
  return (
    <div
      className={s.print}
      data-flipped={flipped}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setFlipped(false)
      }}
    >
      <div ref={stage} className={s.stage}>
        <button
          className={s.pass}
          aria-pressed={flipped}
          onPointerMove={tilt}
          onPointerLeave={(event) =>
            event.currentTarget.style.removeProperty('transform')
          }
          onClick={(event) => {
            event.currentTarget.style.removeProperty('transform')
            toggle()
          }}
        >
          <span className={s.rotor}>
            <span className={s.face + ' ' + s.front} aria-hidden={flipped}>
              <img src="/hackhu.svg" alt="HacKHU" />
              {approved && (
                <img
                  className={s.signature}
                  src={signature}
                  alt="White Hacker"
                />
              )}
              <span className={s.identity} dir="auto">
                {name}
              </span>
            </span>
            <span className={s.face + ' ' + s.reverse} aria-hidden={!flipped}>
              <span className={s.backtitle}>{ROLE_LABEL[role]}</span>
              <span className={s.access}>
                {approved ? (
                  <>
                    자유게시판과 자료게시판에서
                    <br />
                    글을 읽고 쓸 수 있어요.
                  </>
                ) : (
                  <>
                    운영진의 승인 전에는
                    <br />
                    공개된 글만 볼 수 있어요.
                  </>
                )}
              </span>
            </span>
          </span>
        </button>
      </div>
      <button className={s.flip} onClick={toggle}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 10V4h6M3 10a9 9 0 1 1 1.8 7" />
        </svg>
        {action}
      </button>
    </div>
  )
}
