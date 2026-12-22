import { useLayoutEffect, useRef, type PointerEvent } from 'react'
import s from './gallery.module.css'

const reduced = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const clamp = (x: number, low: number, high: number) =>
  Math.max(low, Math.min(high, x))
type Gesture = {
  id: number
  x: number
  start: number
  last: number
  time: number
  speed: number
  target: number
}
function findOrigin(album: number, index: number) {
  const group = document.querySelector<HTMLElement>(
    '[data-origin="' + album + '"]',
  )
  return (
    group?.querySelector<HTMLElement>('[data-index="' + index + '"]') ??
    group?.querySelector<HTMLElement>('[data-photo]')
  )
}
export function usePhotoMotion(
  album: number,
  index: number,
  photoId: number | undefined,
  canPrev: boolean,
  canNext: boolean,
  move: (step: number) => void,
  onBack: () => void,
) {
  const dialog = useRef<HTMLDialogElement>(null),
    stage = useRef<HTMLDivElement>(null)
  const motion = useRef({
    x: 0,
    v: 0,
    frame: 0,
    key: photoId,
    album,
    closing: false,
  })
  const drag = useRef<Gesture | null>(null)
  const initial = useRef({ album, index })
  function draw() {
    const x = motion.current.x
    stage.current
      ?.querySelectorAll<HTMLElement>('[data-offset]')
      .forEach((p) => {
        const d = Number(p.dataset.offset) - x,
          t = Math.abs(d),
          u = Math.min(1, t),
          fall = u * u * (3 - 2 * u)
        p.hidden = t >= 1.94
        if (p.hidden) return
        p.style.transform =
          'translate3d(' +
          d * 88 +
          '%,' +
          fall * 2 +
          '%,0) scale(' +
          (1 - 0.235 * fall) +
          ') rotate(' +
          d * 5 +
          'deg)'
        p.style.opacity = String(Math.min(1, (1.94 - t) * 1.4))
        p.style.filter = 'brightness(' + (1 - 0.49 * fall) + ')'
        p.style.zIndex = String(Math.round((2 - t) * 100))
      })
  }
  function settle(crossing = false) {
    const m = motion.current
    cancelAnimationFrame(m.frame)
    if (reduced() || !m.x) {
      m.x = 0
      m.v = 0
      draw()
      return
    }
    const spring = (crossing ? 11.4 : 14.5) + Math.min(3, Math.abs(m.v) * 0.52)
    if (m.v * m.x < 0)
      m.v = Math.sign(m.v) * Math.min(Math.abs(m.v), spring * Math.abs(m.x))
    let last = performance.now()
    function tick(now: number) {
      // 임계 감쇠 해를 사용해 프레임 간격이 달라도 같은 속도로 정착한다.
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)),
        b = m.v + spring * m.x,
        k = Math.exp(-spring * dt)
      last = now
      m.x = (m.x + b * dt) * k
      m.v = (m.v - spring * b * dt) * k
      if (Math.abs(m.x) < 0.0007 && Math.abs(m.v) < 0.012) {
        m.x = 0
        m.v = 0
      } else m.frame = requestAnimationFrame(tick)
      draw()
    }
    draw()
    m.frame = requestAnimationFrame(tick)
  }
  function travel(origin: HTMLElement, back: boolean) {
    const el = stage.current
    if (!el?.animate || reduced()) return
    const a = origin.getBoundingClientRect(),
      b = el.getBoundingClientRect()
    if (!a.width || !b.width) return
    const from =
      'translate(' +
      (a.left + a.width / 2 - b.left - b.width / 2) +
      'px,' +
      (a.top + a.height / 2 - b.top - b.height / 2) +
      'px) scale(' +
      a.width / b.width +
      ')'
    return el.animate([{ transform: from }, { transform: 'none' }], {
      duration: back ? 400 : 560,
      direction: back ? 'reverse' : 'normal',
      easing: back
        ? 'cubic-bezier(.55,0,.8,.25)'
        : 'cubic-bezier(.2,.76,.17,1)',
      fill: 'backwards',
    })
  }
  useLayoutEffect(() => {
    const el = dialog.current!,
      m = motion.current
    if (el.showModal) el.showModal()
    else el.setAttribute('open', '')
    const origin = findOrigin(initial.current.album, initial.current.index)
    // 목록에서 이미 디코딩한 이미지로 첫 프레임을 채우고 원본 로드 즉시 걷는다.
    const shot = stage.current?.querySelector<HTMLImageElement>(
      '[data-offset="0"] img',
    )
    const source = origin?.querySelector<HTMLImageElement>(
      origin.matches('button') ? 'img' : ':scope > span:last-child img',
    )
    let preview: HTMLImageElement | undefined
    const clearPreview = () => preview?.remove()
    if (
      shot &&
      !shot.complete &&
      source?.naturalWidth &&
      (initial.current.index === 0 ||
        origin?.dataset.index === String(initial.current.index))
    ) {
      preview = new Image()
      preview.alt = ''
      preview.dataset.preview = ''
      preview.src = source.currentSrc
      preview.style.cssText = 'position:absolute;inset:0;pointer-events:none'
      shot.after(preview)
      shot.addEventListener('load', clearPreview, { once: true })
      shot.addEventListener('error', clearPreview, { once: true })
    }
    if (origin) {
      origin.style.opacity = '0'
      travel(origin, false)
    }
    draw()
    if (!reduced())
      stage.current
        ?.querySelectorAll<HTMLElement>('[data-offset="-1"],[data-offset="1"]')
        .forEach((p) =>
          p.animate?.(
            [
              { transform: 'none', opacity: 0 },
              { transform: p.style.transform, opacity: 1 },
            ],
            { duration: 650, easing: 'cubic-bezier(.28,.72,.17,1)' },
          ),
        )
    return () => {
      cancelAnimationFrame(m.frame)
      clearPreview()
      shot?.removeEventListener('load', clearPreview)
      shot?.removeEventListener('error', clearPreview)
      if (origin) origin.style.opacity = ''
      el.close?.()
    }
  }, [])
  useLayoutEffect(() => {
    const m = motion.current
    if (m.key !== photoId) {
      stage.current?.querySelector('[data-preview]')?.remove()
      const former = stage.current?.querySelector<HTMLElement>(
        '[data-id="' + m.key + '"]',
      )
      const crossing = m.album !== album
      // 기준 사진이 바뀌어도 직전 프레임의 화면 좌표(offset - x)를 유지한다.
      m.x += Number(former?.dataset.offset ?? 0)
      m.album = album
      m.key = photoId
      stage.current
        ?.getAnimations?.({ subtree: true })
        .forEach((a) => a.cancel())
      settle(crossing)
    } else draw()
  })
  function close() {
    const m = motion.current,
      el = dialog.current!
    if (m.closing) return
    m.closing = true
    cancelAnimationFrame(m.frame)
    el.classList.add(s.fade)
    const target = findOrigin(album, index)
    if (!target) {
      onBack()
      return
    }
    target.style.opacity = '0'
    const rect = target.getBoundingClientRect()
    if (rect.top < 0 || rect.bottom > innerHeight)
      target.scrollIntoView?.({ block: 'center', behavior: 'instant' })
    stage.current?.getAnimations?.({ subtree: true }).forEach((a) => a.cancel())
    stage.current
      ?.querySelectorAll<HTMLElement>('[data-offset]:not([data-offset="0"])')
      .forEach((p) => {
        if (!p.hidden && !reduced())
          p.animate?.(
            [{ opacity: p.style.opacity }, { opacity: 0, transform: 'none' }],
            { duration: 310, fill: 'both' },
          )
      })
    const finish = () => {
      target.style.opacity = ''
      if (!el.isConnected) return
      el.close?.()
      onBack()
      target.closest('button')?.focus({ preventScroll: true })
    }
    const anim = travel(target, true)
    if (anim) anim.finished.then(finish, finish)
    else finish()
  }
  function start(e: PointerEvent<HTMLDivElement>) {
    const m = motion.current
    if (m.closing || !e.isPrimary || e.button !== 0) return
    cancelAnimationFrame(m.frame)
    e.currentTarget
      .getAnimations?.({ subtree: true })
      .forEach((a) => a.cancel())
    const target = (e.target as HTMLElement).closest<HTMLElement>(
      '[data-offset]',
    )
    drag.current = {
      id: e.pointerId,
      x: e.clientX,
      start: m.x,
      last: e.clientX,
      time: e.timeStamp,
      speed: 0,
      target: Number(target?.dataset.offset ?? 0),
    }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function slide(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const dt = e.timeStamp - d.time
    if (dt > 0) {
      d.speed = d.speed * 0.3 + ((d.last - e.clientX) / dt) * 0.7
      d.last = e.clientX
      d.time = e.timeStamp
    }
    if (reduced()) return
    const x =
        d.start + (d.x - e.clientX) / (e.currentTarget.clientWidth * 0.88),
      bound = clamp(x, canPrev ? -1 : 0, canNext ? 1 : 0)
    motion.current.x = bound + Math.tanh((x - bound) * 3) * 0.09
    draw()
  }
  function end(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    const width = e.currentTarget.clientWidth * 0.88,
      dx = d.x - e.clientX,
      v = d.speed * Math.exp(-Math.max(0, e.timeStamp - d.time - 16) / 38),
      projected = dx + v * 145
    const step =
      e.type !== 'pointerup'
        ? 0
        : Math.abs(dx) < 6
          ? d.target
          : Math.abs(dx) > 9 && Math.abs(projected) > Math.min(125, width * 0.2)
            ? Math.sign(projected)
            : 0
    if (step && (step < 0 ? canPrev : canNext)) {
      motion.current.v = clamp((1000 * v) / width, -6, 6)
      move(step)
    } else {
      motion.current.v = 0
      settle()
    }
  }
  return {
    dialog,
    stage,
    close,
    gesture: {
      onPointerDown: start,
      onPointerMove: slide,
      onPointerUp: end,
      onPointerCancel: end,
      onLostPointerCapture: end,
    },
  }
}
