import { useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { paintPattern } from '../../lib/poster'
import { guides } from './aboutGuides'
import s from './AboutPage.module.css'
const title = (id: number) => guides[id].title.replaceAll(/\r\n?|\n/g, ' ')
function Cover({ id, turn = 0 }: { id: number; turn?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const phase = useRef(0)
  useLayoutEffect(() => {
    const canvas = ref.current
    if (!canvas || typeof ResizeObserver === 'undefined') return
    const color = guides[id].color
    const types = [
      '모집',
      '대회',
      '세미나',
      '운영',
      '세미나',
      '운영',
      '세미나',
    ] as const
    // 앞 자료와 색이 겹치면 도형 무늬를 써서 같은 표지가 나오지 않게 한다.
    const repeated = guides.findIndex((g) => g.color === color) !== id
    const draw = () =>
      paintPattern(canvas, {
        type: types[color],
        phase: phase.current,
        geometryIndex: repeated ? id : undefined,
        pause: color === 5,
        variant: color === 4 ? 0 : color === 6 ? 1 : 2,
      })
    const observer = new ResizeObserver(draw)
    observer.observe(canvas)
    let frame = 0
    const start = performance.now(),
      from = phase.current
    function tick(now: number) {
      const t = Math.min(1, Math.max(0, (now - start) / 540))
      phase.current = from + (turn - from) * (1 - (1 - t) ** 3)
      draw()
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    if (
      turn !== from &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      frame = requestAnimationFrame(tick)
    else draw()
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [id, turn])
  return (
    <span className={s.cover} data-cover={guides[id].color}>
      <canvas ref={ref} />
      <b>{guides[id].title}</b>
      <em aria-hidden="true">HacKHU　/　{String(id + 1).padStart(2, '0')}</em>
    </span>
  )
}
export function GuideButton({
  id,
  mini = false,
  onRead,
}: {
  id: number
  mini?: boolean
  onRead: (id: number) => void
}) {
  const [over, setOver] = useState(false)
  return (
    <button
      data-guide={id}
      className={mini ? s.mini : s.volume}
      onClick={() => onRead(id)}
      onPointerEnter={() => setOver(true)}
      onPointerLeave={() => setOver(false)}
      onFocus={() => setOver(true)}
      onBlur={() => setOver(false)}
    >
      <Cover id={id} turn={Number(over)} />
      {mini && <span aria-hidden="true">{title(id)}</span>}
    </button>
  )
}
function Reader({ id }: { id: number }) {
  const [page, setPage] = useState(0)
  const guide = guides[id]
  const [heading, text] = guide.pages[page]
  const controls = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const el = controls.current
    const dialog = el?.closest('dialog')
    if (!dialog || !el) return
    const move = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault()
        setPage(e.key === 'ArrowRight' ? 1 : 0)
      }
    }
    dialog.addEventListener('keydown', move)
    // 방금 누른 버튼이 비활성화되면 반대쪽 버튼으로 옮긴다. PDF 링크의 포커스는 그대로 둔다.
    if (el.querySelector('button:disabled') === document.activeElement)
      el.querySelector<HTMLButtonElement>('button:enabled')?.focus({
        preventScroll: true,
      })
    return () => dialog.removeEventListener('keydown', move)
  }, [page])
  return (
    <div className={s.reader}>
      <Cover id={id} turn={page} />
      <div className={s.copy}>
        <small>{guide.category}</small>
        <h3>{title(id)}</h3>
        <p>{guide.description}</p>
        <div aria-live="polite">
          <div key={page} className={s.leaf} data-page={page}>
            <h4>{heading}</h4>
            <p>{text}</p>
          </div>
        </div>
        <div ref={controls} className={s.pages}>
          <button
            disabled={!page}
            aria-label="이전 쪽"
            onClick={() => setPage(0)}
          >
            ←
          </button>
          <span>{page + 1} / 2</span>
          <button
            disabled={!!page}
            aria-label="다음 쪽"
            onClick={() => setPage(1)}
          >
            →
          </button>
          <a href={`/about-guides/${id}.pdf`} download={title(id) + '.pdf'}>
            PDF 받기 ↓
          </a>
        </div>
      </div>
    </div>
  )
}
export function GuideLibrary({
  initial,
  onClose,
}: {
  initial: number | 'shelf'
  onClose: () => void
}) {
  const [view, setView] = useState(initial)
  const [query, search] = useState('')
  const box = useRef<HTMLDialogElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const position = useRef(0)
  const origin = useRef<number | null>(
    typeof initial === 'number' ? initial : null,
  )
  const shelf = view === 'shelf'
  useLayoutEffect(() => {
    const el = box.current!
    el.showModal()
    return () => el.close()
  }, [])
  useLayoutEffect(() => {
    const root = body.current!
    root.scrollTop = shelf ? position.current : 0
    const selector = !shelf
      ? 'button'
      : origin.current === null
        ? '[aria-label="닫기"]'
        : '[data-guide="' + origin.current + '"]'
    const target = box.current?.querySelector<HTMLButtonElement>(selector)
    target?.focus({ preventScroll: true })
  }, [shelf])
  const normalize = (val: string) => val.toLowerCase().replaceAll(' ', '')
  const filtered = guides.filter((g) =>
    normalize(title(g.id) + g.category).includes(normalize(query)),
  )
  function read(id: number) {
    origin.current = id
    position.current = body.current!.scrollTop
    setView(id)
  }
  return (
    <dialog
      ref={box}
      aria-labelledby="libTitle"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className={s.bar}>
        <button
          className={s.back}
          aria-hidden={shelf}
          disabled={shelf}
          onClick={() => setView('shelf')}
        >
          ← 서가
        </button>
        <h2 id="libTitle">자료게시판</h2>
        <button className={s.close} aria-label="닫기" onClick={onClose}>
          ×
        </button>
      </div>
      <div className={s.body} ref={body}>
        {view === 'shelf' ? (
          <div className={s.shelf}>
            <input
              type="search"
              aria-label="자료명, 분류 검색"
              placeholder="자료명, 분류 검색"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            {filtered.length ? (
              <div className={s.books}>
                {filtered.map((g) => (
                  <GuideButton key={g.id} id={g.id} onRead={read} />
                ))}
              </div>
            ) : (
              <p role="status">검색 결과가 없습니다.</p>
            )}
          </div>
        ) : (
          <Reader id={view} />
        )}
        <div className={s.foot}>
          공개 예시 자료<Link to="/archive">회원 자료게시판 열기 ↗</Link>
        </div>
      </div>
    </dialog>
  )
}
