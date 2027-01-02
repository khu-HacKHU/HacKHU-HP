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
import { siteRepo } from './clubIntro'
import stack from './assets/plate0.svg'
import paths from './assets/plate1.svg'
import signal from './assets/plate2.svg'
import s from './HomePage.module.css'

const activities = [
  {
    name: '스터디',
    label: '기초 스터디',
    picture: stack,
    alt: '층별로 펼친 메모리 구조',
    tone: s.study,
    text: [
      '시스템 해킹·리버싱과 웹 해킹을 공부합니다.',
      '컴퓨터 구조와 메모리 같은 기초부터 시작합니다. 처음이어도 괜찮습니다.',
    ],
    notice: /스터디|포너블|pwnable|리버싱|웹\s?해킹/i,
  },
  {
    name: '프로젝트',
    label: '팀 프로젝트',
    picture: paths,
    alt: '두 갈래로 나뉘었다 만나는 경로',
    tone: s.team,
    text: [
      '학기마다 팀을 나눠 프로젝트를 합니다.',
      '이 홈페이지도 팀 프로젝트로 만들었습니다. 다른 팀은 CWE 데이터셋과 연합 CTF를 맡았습니다.',
    ],
    notice: /프로젝트/,
    repo: siteRepo,
  },
  {
    name: 'CTF',
    label: '대학 연합 CTF',
    picture: signal,
    alt: '시간에 따라 변하는 신호',
    tone: s.ctf,
    text: [
      '5개 대학 보안 동아리가 함께 HAWSH CTF를 준비하고 있습니다.',
      'CTF는 보안 문제를 풀어 숨겨진 답을 찾는 대회입니다.',
    ],
    notice: /CTF|대회/i,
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
  const related = notices.find((n) => detail.notice.test(n.title))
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
            {a.label}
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
            <p>기초 스터디, 팀 프로젝트, 대학 연합 CTF</p>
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
            <h2 id="activity-title">동아리 활동</h2>
            <button onClick={() => setView('list')}>
              활동 전체 <span aria-hidden="true">→</span>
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
              <strong aria-live="polite">{activity.label}</strong>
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
              {view === 'list' ? '동아리 활동' : detail.label}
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
                {a.label}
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
              {detail.text.map((text) => (
                <p key={text}>{text}</p>
              ))}
              {detail.repo && (
                <a
                  className={s.noticeRow}
                  href={detail.repo}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  GitHub에서 코드 보기 <span aria-hidden="true">↗</span>
                </a>
              )}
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
