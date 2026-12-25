import { useEffect, useState, useRef } from 'react'
import s from './AboutPage.module.css'
function drawSeal(canvas: HTMLCanvasElement, ink: CanvasRenderingContext2D) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const small = matchMedia('(max-width:740px)')
  const image = new Image()
  const tint = ink.createLinearGradient(450, 0, 650, 1080)
  ;['#e8d5ff', '#b579ff', '#b077fa', '#faf6ff', '#c7a9ff'].forEach((c, i) =>
    tint.addColorStop(i / 4, c),
  )
  let x = 500,
    y = 500,
    amp = 0,
    target = 0,
    frame = 0
  function printMark() {
    ink.clearRect(0, 0, 1080, 1080)
    ink.globalCompositeOperation = 'source-over'
    ink.drawImage(image, 0, 0, 1080, 1080)
    ink.globalCompositeOperation = 'source-in'
    ink.fillStyle = tint
    ink.fillRect(0, 0, 1080, 1080)
    ink.globalCompositeOperation = 'source-atop'
    ink.strokeStyle = small.matches ? '#170c3977' : '#160d36cc'
    for (let j = -18; j < 115; j++) {
      ink.lineWidth = 2.7 + 1.1 * Math.cos(j * 0.14)
      ink.beginPath()
      for (let i = 0; i <= 1080; i += 9) {
        const h =
          j * (small.matches ? 18 : 12) +
          58 * Math.sin(i / 185 + j * 0.062) -
          i * 0.14
        const d = ((i - x) ** 2 + (h - y) ** 2) / 41000
        ink.lineTo(i, h + amp * 46 * Math.exp(-d))
      }
      ink.stroke()
    }
  }
  image.onload = printMark
  image.src = '/hackhu-white.png'
  function animate() {
    amp += (target - amp) * 0.15
    if (Math.abs(target - amp) < 0.003) amp = target
    if (image.naturalWidth) printMark()
    frame = amp === target ? 0 : requestAnimationFrame(animate)
  }
  function warp(n: number) {
    target = reduce.matches ? 0 : n
    if (!frame) frame = requestAnimationFrame(animate)
  }

  function move(e: PointerEvent) {
    const r = canvas.getBoundingClientRect()
    x = ((e.clientX - r.left) * 1080) / r.width
    y = ((e.clientY - r.top) * 1080) / r.height
    warp(1)
  }
  const reset = () => warp(0)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerleave', reset)
  canvas.addEventListener('click', reset)
  small.addEventListener('change', reset)
  reduce.addEventListener('change', reset)
  return () => {
    image.onload = null
    cancelAnimationFrame(frame)
    canvas.removeEventListener('pointermove', move)
    canvas.removeEventListener('pointerleave', reset)
    canvas.removeEventListener('click', reset)
    small.removeEventListener('change', reset)
    reduce.removeEventListener('change', reset)
  }
}
export function ClubSeal() {
  const ref = useRef<HTMLCanvasElement>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas || typeof ResizeObserver === 'undefined') return
    const ink = canvas.getContext('2d')
    if (ink) return drawSeal(canvas, ink)
  }, [])
  return (
    <button
      className={s.seal}
      aria-label="해쿠 심벌과 이름의 뜻 보기"
      aria-pressed={open}
      aria-describedby={open ? 'meaning' : undefined}
      onClick={() => setOpen(!open)}
    >
      <canvas ref={ref} width="1080" height="1080" aria-hidden="true" />
      <span id="meaning" className={s.meaning} aria-hidden={!open}>
        <b>
          Hac<span>K</span>
        </b>{' '}
        +{' '}
        <b>
          <span>K</span>HU
        </b>
        <small>
          HacK과 경희대의 영문 약자 KHU가
          <br />K 한 글자를 공유합니다.
        </small>
      </span>
    </button>
  )
}
