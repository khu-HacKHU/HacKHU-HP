import '../../styles/about.css'
import { useState, useRef } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../lib/useAuth'
import { ClubSeal } from './ClubSeal'
import { GuideLibrary, GuideButton } from './GuideLibrary'
import { activities, contacts, intro, join, type Contact } from './clubIntro'
import s from './AboutPage.module.css'

function jump(id: string) {
  const el = document.getElementById(id)
  el?.focus({ preventScroll: true })
  el?.scrollIntoView({
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 'instant'
      : 'smooth',
  })
}
function Jump({ id, children }: { id: string; children: string }) {
  return (
    <button onClick={() => jump(id)}>
      {children} <span aria-hidden="true">{id === 'main' ? '↑' : '↓'}</span>
    </button>
  )
}

export function ContactLink({ kind, address }: Contact) {
  if (kind === 'email') {
    // 공개 메일은 점으로 구분한 계정명과 도메인만 받는다. 빈 구간과 도메인 양끝의 하이픈은 허용하지 않는다.
    const email =
      /^[\w+-]+(?:\.[\w+-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i
    return email.test(address) ? (
      <a href={'mailto:' + address}>{address}</a>
    ) : (
      <span>{address}</span>
    )
  }

  // 외부 주소는 HTTPS 절대 주소만 허용하고 새 탭에 원래 창과 참조 주소를 넘기지 않는다.
  if (!/^https:\/\/[^/\\\s][^\\\s]*$/.test(address) || !URL.canParse(address)) {
    return <span>{address}</span>
  }
  return (
    <a href={address} target="_blank" rel="noopener noreferrer">
      {address}
    </a>
  )
}

function Join() {
  const { restoring, session } = useAuth()
  return (
    <section
      id="join"
      tabIndex={-1}
      className={s.join}
      aria-labelledby="join-title"
    >
      <h2 id="join-title">해쿠에 참여하려면</h2>
      <div className={s.answers}>
        <details open>
          <summary>{join.beginner.question}</summary>
          <div>
            <p>{join.beginner.answer}</p>
          </div>
        </details>
        <details>
          <summary>{join.signup.question}</summary>
          <div>
            <p>{join.signup.answer}</p>
            {!restoring && !session && (
              <Link to="/signup">
                홈페이지 가입하기 <span aria-hidden="true">↗</span>
              </Link>
            )}
          </div>
        </details>
        <details>
          <summary>{join.news.question}</summary>
          <div>
            <p>{join.news.answer}</p>
            <Link to="/notice">
              공지 보러 가기 <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </details>
        <details open>
          <summary>{join.contact.question}</summary>
          <div>
            <p>{join.contact.answer}</p>
            {contacts.map((contact) => (
              <ContactLink key={contact.address} {...contact} />
            ))}
          </div>
        </details>
      </div>
    </section>
  )
}

export function AboutPage() {
  const [active, select] = useState(0)
  const [library, show] = useState<number | 'shelf' | null>(null)
  const photos = useRef<HTMLDivElement>(null)
  const activity = activities[active]
  return (
    <div className={s.page}>
      <div className={s.wrap}>
        <section className={s.hero} aria-label="해쿠 소개">
          <div className={s.intro}>
            <h1>
              <img src="/hackhu.svg" alt="HacKHU" width="535" height="120" />
            </h1>
            <h2 aria-label={intro.label}>{intro.title}</h2>
            <p>
              {intro.lines[0]}
              <br />
              {intro.lines[1]}
              <br />
              {intro.lines[2]}
            </p>
            <div className={s.jump}>
              <Jump id="activity">활동 둘러보기</Jump>

              <Jump id="join">참여 안내</Jump>
            </div>
          </div>
          <ClubSeal />
        </section>
        <section id="activity" tabIndex={-1} aria-labelledby="activity-title">
          <div className={s.head}>
            <h2 id="activity-title">동아리 활동</h2>
            <Link to="/gallery">
              활동 사진 보기 <span aria-hidden="true">↗</span>
            </Link>
          </div>
          <div
            ref={photos}
            className={s.photos}
            role="group"
            aria-label="활동 선택"
          >
            {activities.map(({ title }, i) => (
              <button
                key={title}
                aria-pressed={active === i}
                aria-controls="story"
                onClick={() => select(i)}
                onKeyDown={(e) => {
                  const direction = ['ArrowRight', 'ArrowDown'].includes(e.key)
                    ? 1
                    : ['ArrowLeft', 'ArrowUp'].includes(e.key)
                      ? -1
                      : 0
                  if (!direction) return
                  e.preventDefault()
                  const index =
                    (i + direction + activities.length) % activities.length
                  select(index)
                  photos.current
                    ?.querySelectorAll('button')
                    [index].focus({ preventScroll: true })
                }}
              >
                <span className={s.pic} />
                <strong>{title}</strong>
                <span className={s.sign} aria-hidden="true" />
              </button>
            ))}
          </div>
          <div aria-live="polite" aria-atomic="true" id="story">
            <div className={s.story} key={active}>
              <h3>{activity.heading}</h3>
              <p>{activity.body}</p>
            </div>
          </div>
        </section>
        <section className={s.links} aria-label="활동 관련 자료">
          <div className={s.head}>
            <h3>함께 읽는 자료</h3>
            <button className={s.all} onClick={() => show('shelf')}>
              공개 자료 미리보기
            </button>
          </div>
          <div className={s.picks} key={active}>
            {activity.books.map((id) => (
              <GuideButton key={id} id={id} mini onRead={show} />
            ))}
          </div>
          <Link className={s.all} to="/archive">
            자료게시판으로 이동 ↗
          </Link>
        </section>
        <Join />
      </div>
      <footer>
        <div className={s.wrap}>
          <Link to="/" aria-label="HacKHU 첫 화면으로">
            <img src="/hackhu.svg" width="535" height="120" alt="" />
          </Link>
          <Jump id="main">맨 위로</Jump>
        </div>
      </footer>
      {library !== null && (
        <GuideLibrary initial={library} onClose={() => show(null)} />
      )}
    </div>
  )
}
