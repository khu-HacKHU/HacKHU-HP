import { useLayoutEffect, useRef } from 'react'
import { paint, type PosterSource } from '../../lib/poster'
import s from './members.module.css'
export function Art({ item }: { item: PosterSource }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const c = canvas.current,
      el = c?.parentElement
    if (!c || !el || typeof ResizeObserver === 'undefined') return
    let p = 0,
      frame = 0
    const render = () => paint(c, item, p, 0, true)
    function run(to: number) {
      cancelAnimationFrame(frame)
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
      const start = performance.now(),
        from = p
      function draw(now: number) {
        const t = Math.max(0, Math.min(1, (now - start) / 540))
        p = from + (to - from) * (1 - (1 - t) ** 3)
        render()
        if (t < 1) frame = requestAnimationFrame(draw)
      }
      frame = requestAnimationFrame(draw)
    }
    const enter = () => run(1),
      leave = () => run(0)
    const observer = new ResizeObserver(render)
    observer.observe(c)
    el.addEventListener('pointerenter', enter)
    el.addEventListener('pointerleave', leave)
    el.addEventListener('focus', enter)
    el.addEventListener('blur', leave)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      el.removeEventListener('pointerenter', enter)
      el.removeEventListener('pointerleave', leave)
      el.removeEventListener('focus', enter)
      el.removeEventListener('blur', leave)
    }
  }, [item])
  return <canvas aria-hidden="true" ref={canvas} />
}
export { Icon } from '../../components/BoardIcon'
export function Avatar({ id }: { id: number | null }) {
  const seed = ((id ?? 0) + 7) * 2654435761
  return (
    <span
      className={s.avatar}
      style={{
        color: ['var(--study)', 'var(--ctf)', 'var(--seminar)', 'var(--lilac)'][
          (id ?? 0) % 4
        ],
      }}
    >
      <svg aria-hidden="true" viewBox="0 0 5 5">
        {Array.from({ length: 25 }, (_, i) => {
          const x = i % 5,
            y = Math.floor(i / 5)
          return (seed >> (y * 3 + Math.min(x, 4 - x))) & 1 ? (
            <rect key={i} x={x} y={y} width="1" height="1" />
          ) : null
        })}
      </svg>
    </span>
  )
}
