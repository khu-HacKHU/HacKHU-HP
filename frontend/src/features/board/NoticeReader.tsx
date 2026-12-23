import { useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { NoticeCover } from '../../components/NoticePoster'
import { paint, posterImage, type PosterSource } from '../../lib/poster'
import { isEdited, type Notice } from './types'
import s from './NoticeReader.module.css'

type Entry = { origin: string; anchor: number; items: PosterSource[] }
type Props = {
  actions?: React.ReactNode
  entry: Entry
  id: number
  result: Notice | 'missing' | 'failed' | null
}
const reduced = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

// 목록의 표지와 상세 표지의 실제 위치 차이만큼 이동한다.
function position(from: Element | null, to: Element) {
  if (!from) return 'translateY(24px)'
  const a = from.getBoundingClientRect(),
    b = to.getBoundingClientRect()
  if (a.bottom <= 0 || a.top >= innerHeight || !a.width || !b.width)
    return 'translateY(24px)'
  return (
    'translate(' +
    (a.left - b.left) +
    'px,' +
    (a.top - b.top) +
    'px) scale(' +
    a.width / b.width +
    ',' +
    a.height / b.height +
    ')'
  )
}

export function NoticeReader({ entry, id, result, actions }: Props) {
  const navigate = useNavigate()
  const dialog = useRef<HTMLDialogElement>(null)
  const sheet = useRef<HTMLDivElement>(null)
  const closing = useRef(false)
  const touch = useRef<{ x: number; y: number } | null>(null)
  const [slide, setSlide] = useState<{
    direction: number
    before: PosterSource
  } | null>(null)
  const direction = slide?.direction ?? 0
  const { items, anchor } = entry
  const index = items.findIndex((n) => n.id === id)
  // 연속 입력은 라우터가 직전 글을 그리기 전에 도착할 수 있다.
  const requested = useRef(index)
  const notice = result && typeof result === 'object' ? result : items[index]
  const image = posterImage(id)

  useLayoutEffect(() => {
    const el = dialog.current!,
      body = sheet.current!
    const source = document.querySelector('[data-post="' + anchor + '"]')
    el.showModal()
    if (!reduced()) {
      const face = body.firstElementChild!
      face.animate(
        [{ transform: position(source, face) }, { transform: 'none' }],
        { duration: 650, easing: 'cubic-bezier(.18,.78,.2,1)' },
      )
      body.querySelector('article')?.animate(
        [
          { clipPath: 'inset(0 0 100% 0)', opacity: 0 },
          { clipPath: 'inset(0)', opacity: 1 },
        ],
        {
          duration: 525,
          delay: 190,
          fill: 'backwards',
          easing: 'cubic-bezier(.22,.75,.18,1)',
        },
      )
    }
    return () => {
      el.close()
      if (source instanceof HTMLElement) source.focus({ preventScroll: true })
    }
  }, [anchor])

  useLayoutEffect(() => {
    const el = dialog.current!
    el.scrollTop = 0
    if (!direction || reduced()) return
    const face = sheet.current!.firstElementChild!.lastElementChild!
    const anim = face.animate(
      [
        { clipPath: direction > 0 ? 'inset(0 0 0 100%)' : 'inset(0 100% 0 0)' },
        { clipPath: 'inset(0)' },
      ],
      { duration: 580, easing: 'cubic-bezier(.22,.75,.18,1)' },
    )
    const text = Array.from(face.querySelectorAll('h1,time'), (node) =>
      node.animate(
        [
          { opacity: 0, transform: 'translateX(' + direction * 42 + 'px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 270, delay: 270, fill: 'backwards', easing: 'ease-out' },
      ),
    )
    return () => {
      anim.cancel()
      text.forEach((a) => a.cancel())
    }
  }, [id, direction])

  function move(delta: number) {
    if (closing.current || items.length < 2) return
    requested.current =
      (requested.current + delta + items.length) % items.length
    const target = items[requested.current]
    setSlide({ direction: delta, before: notice })
    void navigate('/notice/' + target.id, { replace: true, state: entry })
  }

  function close() {
    if (closing.current) return
    closing.current = true
    const body = sheet.current!
    const source = document.querySelector('[data-post="' + id + '"]')
    if (reduced()) {
      void navigate(-1)
      return
    }
    body.dataset.closing = ''
    const face = body.firstElementChild!
    const canvas = face.lastElementChild?.querySelector('canvas')
    body
      .querySelector('article')
      ?.animate([{ clipPath: 'inset(0)' }, { clipPath: 'inset(0 0 100% 0)' }], {
        duration: 280,
        fill: 'forwards',
      })
    const start = performance.now()
    function fold(now: number) {
      if (!canvas?.isConnected) return
      const t = Math.max(0, 1 - (now - start) / 490)
      paint(canvas, notice, t * 1.65, t)
      if (t > 0) requestAnimationFrame(fold)
    }
    if (canvas) requestAnimationFrame(fold)
    const animation = face.animate(
      [
        { transform: 'none', opacity: 1 },
        { transform: position(source, face), opacity: 0.15 },
      ],
      { duration: 490, easing: 'cubic-bezier(.55,0,.24,1)', fill: 'forwards' },
    )
    animation.onfinish = () => {
      if (body.isConnected) void navigate(-1)
    }
  }

  return (
    <dialog
      ref={dialog}
      className={s.reader}
      aria-label={notice.title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault()
          if (!e.repeat) move(e.key === 'ArrowRight' ? 1 : -1)
        }
      }}
      onTouchStart={(e) => {
        const p = e.touches[0]
        touch.current =
          e.touches.length === 1 ? { x: p.clientX, y: p.clientY } : null
      }}
      onTouchCancel={() => {
        touch.current = null
      }}
      onTouchEnd={(e) => {
        const start = touch.current
        touch.current = null
        if (!start) return
        const p = e.changedTouches[0],
          dx = p.clientX - start.x
        if (
          Math.abs(dx) > 52 &&
          Math.abs(dx) > Math.abs(p.clientY - start.y) * 1.6
        )
          move(dx < 0 ? 1 : -1)
      }}
    >
      <div className={s.paper} ref={sheet}>
        <div className={s.stage} aria-live="polite">
          {slide && !reduced() && (
            <div key={'old-' + id} className={s.old} aria-hidden="true">
              <NoticeCover notice={slide.before} still />
            </div>
          )}
          <NoticeCover key={id} notice={notice} />
        </div>
        <article>
          <div className={s.story} key={id} aria-busy={result === null}>
            {result === null ? (
              <p role="status">공지를 불러오는 중입니다.</p>
            ) : typeof result === 'string' ? (
              <p role="alert">
                {result === 'missing'
                  ? '없는 공지입니다. 지워졌거나 주소가 잘못되었습니다.'
                  : '공지를 불러오지 못했습니다.'}
              </p>
            ) : (
              <>
                <p className={s.by}>
                  {result.author.name} {isEdited(result) && ' · 수정됨'}
                </p>
                {image && (
                  <img
                    className={s.full}
                    src={image}
                    alt={result.title + ' 포스터'}
                  />
                )}
                {actions}
                <div className={s.copy}>{result.content}</div>
              </>
            )}
          </div>
          <nav aria-label="공지 이동">
            <button disabled={items.length < 2} onClick={() => move(-1)}>
              <span aria-hidden="true">←</span> 이전 글
            </button>
            <button onClick={close}>
              {entry.origin === '/' ? '홈으로' : '공지 목록으로'}
            </button>
            <button disabled={items.length < 2} onClick={() => move(1)}>
              다음 글 <span aria-hidden="true">→</span>
            </button>
          </nav>
        </article>
      </div>
      <button className={s.close} onClick={close} aria-label="공지 닫기">
        ×
      </button>
    </dialog>
  )
}
