import '../../styles/about.css'
import { useState, useRef } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../lib/useAuth'
import { ClubSeal } from './ClubSeal'
import { GuideLibrary, GuideButton } from './GuideLibrary'

import s from './AboutPage.module.css'

// 동아리 공용 연락처 (home/USER-STORIES 2절). 개인 연락처는 넣지 않는다.
const contactEmail = 'khuhackhu@gmail.com'

const activities = [
  {
    title: '포너블 스터디',
    heading: '한 줄씩 실행해 보는 시간',
    body: '짧은 C 프로그램을 놓고 디버거로 한 줄씩 따라갑니다. 실행하기 전에 메모리가 어떻게 바뀔지 각자 예상하고, 실제 결과와 어디서 달라졌는지 함께 살펴봅니다.',
    books: [0, 8],
  },
  {
    title: '팀 프로젝트',
    heading: '이번엔 출제자 쪽에서',
    body: '팀을 꾸려 CTF 문제를 만듭니다. 다른 팀원이 먼저 풀어 보고, 예상하지 못한 풀이가 나오면 문제와 해설을 함께 다듬습니다.',
    books: [2, 3],
  },
  {
    title: '대학 연합 CTF',
    heading: '대회가 끝나고 남는 것',
    body: '다른 대학 보안 동아리와 함께 CTF를 엽니다. 대회가 끝나면 풀지 못한 문제도 다시 펼쳐 보고, 풀이 과정을 라이트업으로 남깁니다.',
    books: [1, 6],
  },
]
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
          <summary>보안 공부가 처음이어도 괜찮나요?</summary>
          <div>
            <p>
              네. 경희대학교 학생이라면 전공, 학년, 보안 경험에 관계없이 참여할
              수 있습니다. 정기 스터디에서 보안의 기초부터 함께 공부합니다.
            </p>
          </div>
        </details>
        <details>
          <summary>홈페이지에 가입하면 동아리원이 되나요?</summary>
          <div>
            <p>
              홈페이지 회원가입과 동아리 지원은 별도 절차입니다. 홈페이지에서
              계정을 만든 뒤에는 운영진의 승인을 받아야 회원 전용 게시판을
              이용할 수 있습니다.
            </p>
            {!restoring && !session && (
              <Link to="/signup">
                홈페이지 가입하기 <span aria-hidden="true">↗</span>
              </Link>
            )}
          </div>
        </details>
        <details>
          <summary>모집 소식은 어디서 확인하나요?</summary>
          <div>
            <p>
              공지게시판에서 동아리 소식과 모집 안내를 확인해 주세요. 로그인하지
              않아도 읽을 수 있습니다.
            </p>
            <Link to="/notice">
              공지 보러 가기 <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </details>
        <details open>
          <summary>더 궁금한 점은 어디에 문의하나요?</summary>
          <div>
            <p>동아리 이메일로 문의해 주세요.</p>
            <a href={`mailto:${contactEmail}`}>{contactEmail}</a>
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
            <h2 aria-label="경희대학교 정보보안 동아리">
              경희대학교 최초의 정보보안 동아리
            </h2>
            <p>
              해쿠의 포너블 스터디는 매주 열립니다.
              <br />
              각자 짠 코드를 나란히 놓고
              <br />
              어디서부터 풀이가 달라졌는지 살펴봅니다.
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
