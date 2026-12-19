import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import {
  category,
  paint,
  palette,
  posterImage,
  type PosterSource,
} from '../lib/poster'
import { toDateText } from '../lib/date'
import s from './NoticePoster.module.css'

export function PosterArt({
  notice,
  open = false,
  still = false,
}: {
  notice: PosterSource
  open?: boolean
  still?: boolean
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const image = posterImage(notice.id)
  useLayoutEffect(() => {
    const c = ref.current,
      el = c?.parentElement
    if (!c || !el || typeof ResizeObserver === 'undefined') return
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0,
      p = 0,
      amount = 0
    function draw() {
      if (c) paint(c, notice, p, amount)
    }
    function animate(target: number) {
      cancelAnimationFrame(frame)
      const start = performance.now(),
        from = p
      function tick(now: number) {
        if (c?.closest('[data-closing]')) return
        const t = reduced.matches
          ? 1
          : Math.max(0, Math.min(1, (now - start) / (open ? 880 : 540)))
        p = from + (target - from) * (1 - (1 - t) ** 3)
        if (open) amount = t
        draw()
        if (t < 1) frame = requestAnimationFrame(tick)
      }
      tick(start)
    }
    const enter = () => animate(1),
      leave = () => animate(0)
    if (still) {
      amount = 1
      p = 1.65
      draw()
    } else if (open) animate(1.65)
    else {
      el.addEventListener('pointerenter', enter)
      el.addEventListener('pointerleave', leave)
      el.addEventListener('focus', enter)
      el.addEventListener('blur', leave)
    }
    const observer = new ResizeObserver(draw)
    observer.observe(c)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      el.removeEventListener('pointerenter', enter)
      el.removeEventListener('pointerleave', leave)
      el.removeEventListener('focus', enter)
      el.removeEventListener('blur', leave)
    }
  }, [notice, open, still])
  return image ? (
    <img className={s.photo} src={image} alt="" />
  ) : (
    <canvas ref={ref} aria-hidden="true" />
  )
}

export function NoticePoster({
  notice,
  items,
  compact = false,
  children,
  onOpen,
}: {
  notice: PosterSource
  items: PosterSource[]
  compact?: boolean
  onOpen?: () => void
  children?: ReactNode
}) {
  const { pathname, search } = useLocation()
  return (
    <Link
      onClick={onOpen}
      className={compact ? s.compact : s.tile}
      data-cover={palette(notice)}
      data-post={notice.id}
      to={'/notice/' + notice.id}
      state={{
        origin: pathname + search,
        anchor: notice.id,
        items: items.map(({ id, title, createdAt }) => ({
          id,
          title,
          createdAt,
        })),
      }}
    >
      <PosterArt notice={notice} />
      <time dateTime={notice.createdAt}>{toDateText(notice.createdAt)}</time>
      <strong>{notice.title}</strong>
      {children}
      {!compact && <span aria-hidden="true">↗</span>}
    </Link>
  )
}

export function NoticeCover({
  notice,
  still = false,
}: {
  notice: PosterSource
  still?: boolean
}) {
  return (
    <div className={s.cover} data-cover={palette(notice)}>
      <PosterArt notice={notice} open still={still} />
      <time dateTime={notice.createdAt}>
        {toDateText(notice.createdAt)}　/　{category(notice.title)}
      </time>
      <h1>{notice.title}</h1>
    </div>
  )
}
