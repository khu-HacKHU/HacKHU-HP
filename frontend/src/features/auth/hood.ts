// 후디의 가로 단면을 한 번만 추출하고 같은 선을 원형으로 감아 열쇠구멍을 만든다.
export const unlockDuration = 1470
// 캔버스에 쓰는 색 (UI-DESIGN-SYSTEM 2절). 바탕은 tokens.css의 --bg와 같은 값이다.
const inks = ['#e8d5ff', '#b579ff', '#ae79fa', '#faf6ff', '#c7a9ff']
const threadInk = '#160d36c9'
const threadInkCompact = '#180d3955'
const keyholeInk = '#0f1022'
function paint(gradient: CanvasGradient, stops: number[]) {
  stops.forEach((stop, i) => gradient.addColorStop(stop, inks[i]))
}
export function createHood(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d')
  if (!context) return
  const ctx = context
  const img = new Image(),
    reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const { sin, cos, PI, exp } = Math,
    size = 960
  canvas.width = canvas.height = size
  const clamp = (x: number) => Math.min(1, Math.max(0, x))
  const ease = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x))
  const state = [0, 0, 0],
    goal = state.slice()
  let shape = 0,
    start: number | null = null,
    last = 0,
    frame = 0,
    x = 480,
    y = 480
  let rows: { v: number; ranges: number[][] }[] = [],
    compact = false
  // 창 크기가 바뀌면 캔버스 크기만 맞춘다. 단면은 처음과 compact가 바뀔 때만 추출한다.
  function trace() {
    if (!img.naturalWidth) return
    const small = canvas.clientWidth < 235
    const res = Math.min(
      1152,
      Math.round(canvas.getBoundingClientRect().width * devicePixelRatio),
    )
    const stale = !rows.length || small !== compact
    if (!res || (res === canvas.width && !stale)) return
    if (stale) extract(small)
    if (!rows.length) return
    canvas.width = canvas.height = res
    // 전환 첫 장면은 이전 단면으로 그린 것이라 다시 그리게 한다.
    sheet.width = 0
    ctx.setTransform(res / size, 0, 0, res / size, 0, 0)
    ctx.imageSmoothingQuality = 'high'
    render()
    canvas.dataset.ready = 'true'
  }
  function extract(small: boolean) {
    const buffer = document.createElement('canvas')
    buffer.width = buffer.height = size
    const ink = buffer.getContext('2d')
    if (!ink) return
    compact = small
    ink.drawImage(img, 0, 0, size, size)
    const raw = ink.getImageData(0, 0, size, size).data
    const count = (compact ? 48 : 92) * 5
    rows = []
    for (let j = 0; j < count; j++) {
      const v = (j + 0.5) / count
      const ranges = []
      let left = -1
      for (let i = 0; i <= size; i++) {
        const h = Math.floor(size * v + bend(i / size, v))
        const inside =
          i < size && h >= 0 && h < size && raw[4 * (h * size + i) + 3] > 120
        if (inside && left === -1) left = i
        if (!inside && left !== -1) {
          if (i - left >= 2) ranges.push([left / size, i / size])
          left = -1
        }
      }
      rows.push({ v, ranges })
    }
  }
  function bend(u: number, v: number) {
    return 34 * sin(6 * u + v * 5) - 95 * (u - 0.5)
  }
  function palette() {
    const [join, focus] = state
    const tint = ctx.createLinearGradient(
      360 + join * 180,
      0,
      605 - join * 170,
      960,
    )
    const center = 0.72 - 0.24 * join - 0.053 * focus
    paint(tint, [0, center * 0.45, center * 0.81, center, 1])
    return tint
  }
  function hood(tint: CanvasGradient) {
    ctx.drawImage(img, 0, 0, size, size)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-in'
    ctx.fillStyle = tint
    ctx.fillRect(0, 0, size, size)
    ctx.globalCompositeOperation = 'source-atop'
    ctx.strokeStyle = compact ? threadInkCompact : threadInk
    const [join, focus, ripple] = state
    const count = rows.length / 5
    for (let j = -10; j < count + 10; j++) {
      ctx.lineWidth = (compact ? 2.1 : 2.45) + 0.95 * cos(j * 0.14)
      ctx.beginPath()
      for (let i = 0; i <= size; i += 10) {
        const h =
          (j * size) / count +
          bend(i / size, j / count) +
          (join * 28 + focus * 9) * cos(i / 180 + j * 0.07)
        ctx.lineTo(
          i,
          h + ripple * 42 * exp(-((i - x) ** 2 + (h - y) ** 2) / 35000),
        )
      }
      ctx.stroke()
    }
    ctx.globalCompositeOperation = 'source-over'
  }
  function weave(ctx: CanvasRenderingContext2D, t: number) {
    const blend = ease(t)
    const ring = ctx.createLinearGradient(
      -0.26 - 0.43 * blend,
      -1,
      0.26 + 0.43 * blend,
      1,
    )
    paint(ring, [0, 0.29, 0.57, 0.72, 1])
    ctx.save()
    ctx.translate(480, 480)
    const theta = PI * Math.max(0.00001, t),
      delta = sin(PI * t)
    const scale =
      (480 - 44 * ease(t / 0.25)) / (1 + 0.27 * delta * delta + 0.12 * delta)
    ctx.scale(scale, scale)
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    ctx.strokeStyle = ring
    const A = (1 - t) / theta + 0.545,
      B = 1 - 0.2 * delta - 0.58 * t
    const center = A * (1 - cos(theta)) * 0.5
    const twist = ease((t - 0.16) / 0.84)
    const thin = ease((t - 0.045) / 0.42)
    const N = rows.length
    for (let j = 0; j < N; j++) {
      if (thin === 1 && j % 5 !== 2) continue
      const { v, ranges } = rows[j]
      const z = 2 * v - 1,
        amp = sin(PI * v) ** 0.86
      // 글자 안쪽의 작은 틈을 먼저 닫고, 양 끝은 스카프를 따라 조금 늦게 감는다.
      const bridge = ease((t - 0.04) / 0.29)
      const reach = ease((t - 0.09 - 0.04 * v) / 0.43)
      const loop = reach >= 1
      const seg =
        loop || !ranges.length
          ? [[0, 1]]
          : bridge === 1
            ? [[ranges[0][0], ranges[ranges.length - 1][1]]]
            : ranges
      const phi = 6 * (1 - v) + 0.65
      const rot = twist * (0.45 + z * 0.7) + 0.24 * delta
      const rcos = cos(rot),
        rsin = sin(rot)

      const strand = j % 5 === 2
      const width = ((compact ? 6.8 : 3.6) * scale) / 480
      const weight = strand
        ? width + ((compact ? 4.1 : 2.15) - width) * thin
        : width
      ctx.globalAlpha =
        (strand ? 1 : 1 - thin) * (ranges.length ? 1 : ease((t - 0.45) / 0.2))
      ctx.lineWidth = weight / scale
      ctx.beginPath()
      for (let n = 0; n < seg.length; n++) {
        const [a, b] = seg[n]
        const l = loop
          ? 0
          : a + (n ? bridge : reach) * ((n ? (seg[n - 1][1] + a) / 2 : 0) - a)
        const r = loop
          ? 1
          : b +
            (n + 1 < seg.length ? bridge : reach) *
              ((n + 1 < seg.length ? (seg[n + 1][0] + b) / 2 : 1) - b)
        if (r - l < 0.001) continue
        const steps = Math.max(2, Math.ceil((r - l) * (74 + 110 * t)))
        for (let k = 0; k <= steps; k++) {
          const u = l + ((r - l) * k) / steps,
            angle = (2 * u - 1) * theta
          const w = ((1 - t) * bend(u, v)) / 480
          const wave =
            twist *
            ((0.073 * (1 - v) + amp * 0.199) * cos(3 * angle + phi) +
              amp * 0.082 * cos(5 * angle + phi * 1.65))
          const radius = A - B * (z + w) + wave
          const xx = radius * sin(angle),
            yy = A - radius * cos(angle) - center
          const X = xx * rcos - yy * rsin,
            Y = xx * rsin + yy * rcos + 0.44 * delta * delta
          if (k === 0) ctx.moveTo(X, Y)
          else ctx.lineTo(X, Y)
        }
      }
      ctx.stroke()
    }
    ctx.globalAlpha = 1
    const opening = ease((t - 0.5) / 0.44)
    if (opening) {
      ctx.translate(-0.09 * (1 - opening), 0.05 * (1 - opening))
      ctx.scale(opening, opening)
      ctx.fillStyle = keyholeInk
      ctx.beginPath()
      ctx.arc(0, -0.064, 0.174, 0, 2 * PI)
      ctx.fill()
      ctx.beginPath()
      ctx.moveTo(-0.043, 0.05)
      ctx.lineTo(0.043, 0.05)
      ctx.lineTo(0.139, 0.333)
      ctx.lineTo(-0.139, 0.333)
      ctx.fill()
    }
    ctx.restore()
  }

  function render() {
    if (!rows.length) return
    ctx.clearRect(0, 0, size, size)
    if (shape < 0.085) {
      hood(palette())
      if (!shape) return
      // 시작 단면은 포커스와 무관하므로 한 번만 그려서 재사용한다.
      if (sheet.width !== canvas.width) {
        sheet.width = sheet.height = canvas.width
        const layer = sheet.getContext('2d')
        if (!layer) return
        layer.setTransform(sheet.width / size, 0, 0, sheet.width / size, 0, 0)
        weave(layer, 0)
      }
      ctx.save()
      ctx.globalAlpha = ease(shape / 0.085)
      ctx.globalCompositeOperation = 'destination-out'
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, size, size)
      ctx.globalCompositeOperation = 'lighter'
      ctx.drawImage(sheet, 0, 0, size, size)
      ctx.restore()
    } else {
      const d = (shape - 0.085) / 0.915
      weave(ctx, d < 0.06 ? (d * d * (2 - d / 0.06)) / 0.06 : d)
    }
  }
  const sheet = document.createElement('canvas')
  sheet.width = 0
  function progress(time: number) {
    const t = clamp(time)
    // 양 끝의 속도를 0으로 맞추고 마지막 회전에서 조금 더 감속한다.
    return ease(t) - 0.65 * t * t * (1 - t) * (1 - t) * (1 - 2 * t)
  }
  function tick(now: number) {
    frame = 0
    const k = reduce.matches
      ? 1
      : 1 - exp(-Math.max(0, Math.min(60, now - last)) / 110)
    last = now
    goal.forEach((v, i) => {
      state[i] =
        Math.abs(v - state[i]) < 0.002 ? v : state[i] + (v - state[i]) * k
    })
    if (start !== null)
      shape = reduce.matches ? 1 : progress((now - start) / unlockDuration)
    render()
    if ((start !== null && shape < 1) || state.some((n, i) => n !== goal[i]))
      wake()
  }
  function wake() {
    if (!frame) {
      last = performance.now()
      frame = requestAnimationFrame(tick)
    }
  }
  function set(i: number, v: number) {
    goal[i] = reduce.matches ? 0 : v
    wake()
  }
  img.onload = trace
  img.src = '/hackhu-white.png'
  const observer = new ResizeObserver(trace)
  observer.observe(canvas)
  canvas.onpointermove = (e) => {
    if (reduce.matches || e.pointerType === 'touch' || start !== null) return
    x = (e.offsetX * size) / canvas.clientWidth
    y = (e.offsetY * size) / canvas.clientHeight
    set(2, 1)
  }
  canvas.onpointerleave = () => set(2, 0)
  reduce.onchange = () => {
    if (reduce.matches) goal.fill(0)
    wake()
  }

  return {
    focus: (level: number) => set(1, level),
    update(signup: boolean, complete: boolean) {
      set(0, signup ? (complete ? 1.32 : 1) : 0)
      if (complete && !signup) {
        set(2, 0)
        start = performance.now()
      }
    },
    dispose() {
      cancelAnimationFrame(frame)
      observer.disconnect()
      img.onload = null
      canvas.onpointermove = canvas.onpointerleave = null
      reduce.onchange = null
    },
  }
}
