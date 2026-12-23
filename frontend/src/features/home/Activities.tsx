import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type KeyboardEvent,
} from 'react'
import { NoticePoster } from '../../components/NoticePoster'
import type { RecentNotice } from './types'
import { Link } from 'react-router'
import { createNetwork } from './network'
import stack from './assets/plate0.svg'
import paths from './assets/plate1.svg'
import signal from './assets/plate2.svg'
import s from './HomePage.module.css'

const activities = [
  {
    name: 'Pwnable',
    label: 'Pwnable 스터디',
    topic: '스택 프레임',
    title: '함수가 끝나면 스택은 어떻게 달라질까?',
    picture: stack,
    alt: '층별로 펼친 메모리 구조',
    tone: s.study,
    text: '함수를 호출하기 전과 돌아온 뒤의 메모리를 나란히 그려 봅니다. 같은 함수를 두 번 호출하면 지역 변수는 어디에 놓일까요? 디버거로 실행 순서를 따라가며 그림과 실제 동작을 비교합니다.',
  },
  {
    name: 'CTF',
    label: '대학 연합 CTF',
    topic: '팀 회고',
    title: '한 문제, 두 가지 풀이 순서',
    picture: paths,
    alt: '두 갈래로 나뉘었다 만나는 경로',
    tone: s.ctf,
    text: '다른 대학 동아리와 함께하는 CTF에서는 팀별로 보안 문제를 풉니다. 대회가 끝나면 첫 단서와 생각을 바꾼 지점을 짚어 보며 같은 문제에 서로 어떻게 접근했는지 나눕니다.',
  },
  {
    name: '세미나',
    label: '세미나',
    topic: '프로그램의 시작',
    title: 'main이 실행되기 전의 시간',
    picture: signal,
    alt: '시간에 따라 변하는 신호',
    tone: s.seminar,
    text: 'C 프로그램에서 가장 먼저 만나는 함수는 main입니다. 프로그램을 실행한 순간부터 main에 도착할 때까지 무슨 일이 일어날까요? 프로그램이 준비되는 과정을 시간순으로 살펴봅니다.',
  },
]

function Network({
  index,
  choose,
  blocked,
}: {
  index: number
  choose: (i: number) => void
  blocked: boolean
}) {
  const art = useRef<HTMLButtonElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const network = useRef<ReturnType<typeof createNetwork>>(undefined)
  const [playing, setPlaying] = useState(
    () => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  )
  useEffect(() => {
    if (
      !art.current ||
      !canvas.current ||
      !window.ResizeObserver ||
      !window.IntersectionObserver
    )
      return
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const change = () => setPlaying(!preference.matches)
    preference.addEventListener('change', change)
    network.current = createNetwork(art.current, canvas.current, choose)
    return () => {
      preference.removeEventListener('change', change)
      network.current?.destroy()
      network.current = undefined
    }
  }, [choose])
  useEffect(() => network.current?.selectPath(index), [index])
  useEffect(() => network.current?.play(playing), [playing])
  useEffect(() => network.current?.block(blocked), [blocked])
  return (
    <>
      <button
        ref={art}
        className={s.art}
        aria-label="그래픽에서 다음 활동 선택"
      >
        <canvas ref={canvas} aria-hidden="true" />
      </button>
      <button
        className={s.pause}
        aria-label={playing ? '그래픽 일시 정지' : '그래픽 재생'}
        onClick={() => setPlaying(!playing)}
      >
        {playing ? 'Ⅱ' : '▷'}
      </button>
    </>
  )
}

type View = 'list' | 'detail' | 'fromList'

export function Activities({
  children,
  notices,
}: {
  children: ReactNode
  notices: RecentNotice[]
}) {
  const [selected, setSelected] = useState(0)
  const [preview, setPreview] = useState<number | null>(null)
  const [view, setView] = useState<View | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const index = preview ?? selected
  const activity = activities[index]
  const detail = activities[selected]
  const related = notices.find((n) =>
    [/포너블|pwnable/i, /CTF|대회/i, /세미나|발표/][selected].test(n.title),
  )
  useEffect(() => {
    if (!view) return
    const el = dialog.current
    if (!el) return
    if (!el.open) el.showModal()
    if (view === 'list')
      el.querySelector<HTMLButtonElement>('[aria-current="true"]')?.focus()
    else el.querySelector<HTMLButtonElement>('button')?.focus()
  }, [view])
  function select(i: number) {
    setSelected(i)
    setPreview(null)
  }
  function move(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key))
      return
    e.preventDefault()
    const next =
      (i +
        (['ArrowLeft', 'ArrowUp'].includes(e.key) ? -1 : 1) +
        activities.length) %
      activities.length
    e.currentTarget.parentElement?.querySelectorAll('button')[next]?.focus()
    select(next)
  }
  function choices(rail: boolean) {
    return activities.map((a, i) => (
      <button
        key={a.name}
        className={a.tone}
        aria-pressed={index === i}
        aria-controls="activity-feature"
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse') setPreview(i)
        }}
        onPointerLeave={() => setPreview(null)}
        onFocus={(e) => {
          if (e.currentTarget.matches(':focus-visible')) setPreview(i)
        }}
        onBlur={() => setPreview(null)}
        onClick={() => select(i)}
        onKeyDown={(e) => move(e, i)}
      >
        {rail ? (
          a.name
        ) : (
          <>
            <span aria-hidden="true">0{i + 1}</span>
            {a.label} · {a.topic}
          </>
        )}
      </button>
    ))
  }
  return (
    <>
      <section className={s.hero} aria-labelledby="hero-title">
        <Network index={index} choose={setSelected} blocked={view !== null} />
        <div className={s.stage}>
          <div className={s.copy}>
            <h1 id="hero-title">
              <img
                src="/hackhu.svg"
                alt="경희대학교 최초의 정보보안 동아리 HacKHU"
                width="535"
                height="120"
              />
            </h1>
            <p>경희대학교 정보보안 동아리</p>
            <p>Pwnable 스터디와 대학 연합 CTF</p>
            <Link to="/about">
              동아리 소개 <span aria-hidden="true">→</span>
            </Link>
          </div>
          <div role="group" aria-label="네트워크 활동 선택" className={s.rail}>
            {choices(true)}
          </div>
        </div>
      </section>
      <div className={s.news}>
        <section aria-labelledby="activity-title">
          <div className={s.head}>
            <h2 id="activity-title">스터디 주제</h2>
            <button onClick={() => setView('list')}>
              주제 전체 <span aria-hidden="true">→</span>
            </button>
          </div>
          <button
            id="activity-feature"
            className={s.feature}
            onClick={() => {
              select(index)
              setView('detail')
            }}
          >
            <img src={activity.picture} alt="" width="400" height="300" />
            <span key={activity.name} className={activity.tone}>
              <small>{activity.label}</small>
              <strong aria-live="polite">{activity.title}</strong>
              <span>활동 보기　→</span>
            </span>
          </button>
          <div role="group" aria-label="대표 활동 선택" className={s.picks}>
            {choices(false)}
          </div>
        </section>
        {children}
      </div>
      {view && (
        <dialog
          ref={dialog}
          aria-labelledby="activity-dialog"
          className={s.dialog}
          onClose={() => setView(null)}
        >
          <div className={s.head}>
            <h2 id="activity-dialog">
              {view === 'list' ? '스터디 주제' : detail.title}
            </h2>
            <button aria-label="닫기" onClick={() => dialog.current?.close()}>
              ×
            </button>
          </div>
          {view === 'list' ? (
            activities.map((a, i) => (
              <button
                className={s.row}
                key={a.name}
                aria-current={selected === i}
                onClick={() => {
                  select(i)
                  setView('fromList')
                }}
              >
                {a.title}
              </button>
            ))
          ) : (
            <>
              {view === 'fromList' && (
                <button className={s.row} onClick={() => setView('list')}>
                  ← 활동 목록
                </button>
              )}
              <img
                src={detail.picture}
                alt={detail.alt}
                width="400"
                height="300"
              />
              <p>{detail.text}</p>
              {related && (
                <NoticePoster
                  notice={related}
                  compact
                  items={notices}
                  onOpen={() => dialog.current?.close()}
                />
              )}
            </>
          )}
        </dialog>
      )}
    </>
  )
}
