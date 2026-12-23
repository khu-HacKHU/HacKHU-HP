// 네 개의 베지어 구간을 잇고, 각 구간을 따라 움직이는 선과 활동 선택점을 그린다.
export function createNetwork(
  art: HTMLButtonElement,
  canvas: HTMLCanvasElement,
  onChoose: (index: number) => void,
) {
  const context = canvas.getContext('2d')
  if (!context) return
  const ctx = context
  const events = new AbortController()
  const { signal } = events
  let blocked = false
  const tracks = [
    { x: 0, y: 0, line: 6, knot: 120, color: '#d3aaff', bend: -25, tilt: -9 },
    { x: 0, y: 0, line: 25, knot: 66, color: '#80e7ff', bend: 28, tilt: -20 },
    { x: 0, y: 0, line: 15, knot: 86, color: '#ff98d7', bend: 10, tilt: -29 },
  ]
  let active = 0
  const intensity = [1, 0, 0]
  let inView = true,
    tx = 0,
    ty = 0

  const { sin, cos, PI } = Math
  let w = 0,
    h = 0,
    unit = 0,
    ox = 0,
    oy = 0,
    run = false,
    clock = 0,
    last = 0,
    frame = 0,
    px = -999,
    py = 0,
    hover = 0,
    inside = false,
    pulse = -10,
    source = 0.5
  let seed = 734
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const sparks = Array.from({ length: 480 }, () => [rnd(), rnd(), rnd(), rnd()])
  const N = 180,
    M = 49
  const nodes = Array.from({ length: 110 }, () => [rnd(), rnd(), rnd(), rnd()])
  const paths = Array.from({ length: M }, () => new Float32Array(2 * N + 2))
  const axis = new Float32Array((N + 1) * 7)
  function resize() {
    w = art.clientWidth
    h = art.clientHeight
    if (!w || !h) return
    const dpr = Math.min(w < 800 ? 1.8 : 1.25, devicePixelRatio)
    canvas.width = w * dpr
    canvas.height = h * dpr
    unit =
      w <= 720
        ? Math.min(w / 830, (h - 183) / 510)
        : Math.min(w / 1440, h / 582)
    ox = w <= 720 ? w * 0.5 : w * 0.734
    oy = w <= 720 ? 204 + (h - 204) * 0.5 : h * 0.5
    ctx.setTransform(dpr * unit, 0, 0, dpr * unit, ox * dpr, oy * dpr)
    render()
  }
  function render() {
    if (!unit) return
    ctx.save()
    const t = clock * 0.68
    ctx.clearRect(-ox / unit, -oy / unit, w / unit, h / unit)
    if (w <= 720) {
      ctx.beginPath()
      ctx.rect(-ox / unit, (188 - oy) / unit, w / unit, h / unit)
      ctx.clip()
    }
    ctx.globalCompositeOperation = 'lighter'
    const verts = [
      [-1100, 540],
      [-610, 200],
      [-385, 360],
      [-65, 25],
      [260, -320],
      [362, 118],
      [100, 143],
      [-270, 189],
      [-381, -239],
      [-82, -150],
      [141, -94],
      [240, 72],
      [760, -276],
    ]
    for (let l = 0; l < verts.length; l++) {
      verts[l][0] += 42 * sin(t * 0.44 + l * 1.7)
      verts[l][1] += 51 * cos(t * 0.54 + l * 1.1)
    }
    for (let l = 3; l <= 9; l += 3)
      for (let j = 0; j < 2; j++)
        verts[l][j] = (verts[l - 1][j] + verts[l + 1][j]) * 0.5
    for (let i = 0; i <= N; i++) {
      const u = i / N,
        q = Math.min(3, Math.floor(u * 4)),
        v = 4 * u - q,
        a = 1 - v
      let x = 0,
        y = 0
      for (let j = 0; j < 4; j++) {
        const l = q * 3 + j,
          b = [a * a * a, 3 * v * a * a, 3 * v * v * a, v * v * v][j]
        x += verts[l][0] * b
        y += verts[l][1] * b
      }
      // 초점 주변만 변형해 다른 영역의 선과 교차점은 제자리에 유지한다.
      for (let n = 0; n < tracks.length; n++) {
        const track = tracks[n]
        const strength =
          intensity[n] * Math.exp(-(((i - track.knot) / 16) ** 2))
        x += track.bend * strength
        y += track.tilt * strength
      }
      const dist = ((x - px) ** 2 + (y - py) ** 2) / 26000,
        weight = hover * Math.exp(-dist)
      const z = sin(16 * u - t * 0.34),
        wave =
          Math.min(1, Math.max(0, (clock - pulse) * 6)) *
          Math.exp(
            -(((Math.abs(u - source) - (clock - pulse) * 0.22) * 27) ** 2),
          )
      const r = 48 + 26 * z + 20 * sin(u * 29 + t * 0.42) + wave * 28
      const p = i * 7
      axis[p] = x + (px - x) * weight * 0.35
      axis[p + 1] = y + (py - y) * weight * 0.35
      axis[p + 2] = r
      axis[p + 3] = u * 19 + t * 0.32
      axis[p + 4] = wave
      axis[p + 5] = z
      axis[p + 6] = weight
    }
    // 하단 활동 버튼과 모바일의 본문 영역에 초점이 가려지지 않게 주변 곡선도 함께 이동한다.
    for (const { line, knot } of tracks) {
      const p = knot * 7,
        f = line / (M - 1),
        angle = axis[p + 3] + f * PI * 1.68
      const x =
        axis[p] + axis[p + 2] * (cos(angle) * 0.76 + sin(angle * 0.5) * 0.31)
      const y =
        axis[p + 1] +
        axis[p + 2] * (sin(angle) + 0.38 * sin(angle * 2 + t * 0.2)) +
        (f - 0.5) * 49
      const dx =
        Math.max((21 - ox) / unit, Math.min((w - 21 - ox) / unit, x)) - x
      const dy =
        Math.max(
          ((w <= 720 ? 236 : 24) - oy) / unit,
          Math.min((h - 70 - oy) / unit, y),
        ) - y
      if (!dx && !dy) continue
      for (let i = -15; i <= 15; i++) {
        const amount = 0.5 + 0.5 * cos((PI * i) / 15)
        axis[p + 7 * i] += dx * amount
        axis[p + 7 * i + 1] += dy * amount
      }
    }
    const cloud = nodes.map(([a, b, c, e]) => {
      const i = Math.floor((0.15 + 0.83 * a) * N) * 7
      const theta = b * PI * 2 + t * (c - 0.5) * 0.42,
        reach = 35 + e * 170
      const x = axis[i] + cos(theta) * reach,
        y = axis[i + 1] + sin(theta) * reach
      return [x, y, Math.max(0, Math.min(1, (x + 475) / 155)), c]
    })
    ctx.lineWidth = 0.72 / Math.sqrt(unit)
    for (let i = 0; i < cloud.length; i++) {
      const [x, y, f, c] = cloud[i]
      for (let j = 0; j < i; j++) {
        const [a, b, g] = cloud[j],
          d = (x - a) ** 2 + (y - b) ** 2
        if (d > 12300) continue
        ctx.strokeStyle =
          'rgba(159,134,255,' + 0.39 * (1 - d / 12300) * f * g + ')'
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(a, b)
        ctx.stroke()
      }
      ctx.fillStyle = 'rgba(204,176,255,' + f * (0.28 + 0.62 * c) + ')'
      ctx.beginPath()
      ctx.arc(x, y, (0.85 + c * 1.35) / Math.sqrt(unit), 0, PI * 2)
      ctx.fill()
      if (c > 0.93) {
        ctx.beginPath()
        ctx.arc(x, y, 5 / Math.sqrt(unit), 0, PI * 2)
        ctx.strokeStyle = '#d0adff66'
        ctx.stroke()
      }
    }
    for (let j = 0; j < M; j++) {
      const line = paths[j],
        f = j / (M - 1),
        a = f * PI * 1.68
      ctx.beginPath()
      for (let i = 0; i <= N; i++) {
        const p = i * 7,
          r = axis[p + 2],
          angle = axis[p + 3] + a
        const x = (line[2 * i] =
          axis[p] + r * (cos(angle) * 0.76 + sin(angle * 0.5) * 0.31))
        const y = (line[2 * i + 1] =
          axis[p + 1] +
          r * (sin(angle) + 0.38 * sin(angle * 2 + t * 0.2)) +
          (f - 0.5) * 49)
        if (i) ctx.lineTo(x, y)
        else ctx.moveTo(x, y)
      }
      ctx.lineWidth = (j % 6 === 0 ? 1.25 : 0.72) / Math.sqrt(unit)
      ctx.strokeStyle =
        j % 6 === 0
          ? 'rgba(202,164,255,.56)'
          : j < 17
            ? 'rgba(170,118,255,.36)'
            : j < 33
              ? 'rgba(101,94,248,.42)'
              : 'rgba(226,143,242,.32)'
      ctx.stroke()
    }
    for (let i = 0; i <= N; i += 2) {
      const off = i * 2,
        highlight = axis[i * 7 + 4] + axis[i * 7 + 6]
      ctx.beginPath()
      for (let j = 0; j < M; j += 3) {
        const l = paths[j]
        if (j) ctx.lineTo(l[off], l[off + 1])
        else ctx.moveTo(l[off], l[off + 1])
      }
      ctx.strokeStyle = 'rgba(197,163,255,' + (0.115 + 0.45 * highlight) + ')'
      ctx.lineWidth = 0.65 / Math.sqrt(unit)
      ctx.stroke()
    }
    for (const [a, b, c, e] of sparks) {
      const i = Math.floor(a * N),
        l = paths[Math.floor(b * M)],
        p = i * 7
      const distance = e > 0.58 ? 0 : Math.pow(c, 3) * 170
      const x = l[i * 2] + distance * sin(e * 57 + t * 0.19),
        y = l[i * 2 + 1] + distance * cos(e * 86 + t * 0.27)
      const r = (0.45 + 1.5 * e + axis[p + 4] * 2) / Math.sqrt(unit)
      ctx.fillStyle =
        'rgba(223,203,255,' +
        (0.26 + 0.47 * e + 0.2 * sin(t * 1.4 + c * 58)) +
        ')'
      ctx.fillRect(x - r / 2, y - r / 2, r, r)
      if (c > 0.976) {
        ctx.fillRect(x - 4, y, 8, 0.8)
        ctx.fillRect(x, y - 4, 0.8, 8)
      }
    }
    for (let j = 0; j < 12; j++) {
      const l = paths[(j * 17) % M],
        q = ((j * 0.137 + t * (0.021 + 0.006 * (j % 4))) % 1) * N,
        i = Math.floor(q) * 2,
        k = q % 1
      const x = l[i] + (l[i + 2] - l[i]) * k,
        y = l[i + 1] + (l[i + 3] - l[i + 1]) * k
      ctx.beginPath()
      ctx.arc(x, y, 2.6 / Math.sqrt(unit), 0, PI * 2)
      ctx.fillStyle = '#f9dfff'
      ctx.fill()
      ctx.beginPath()
      ctx.arc(x, y, 6 / Math.sqrt(unit), 0, PI * 2)
      ctx.strokeStyle = '#d8aaff82'
      ctx.stroke()
    }
    drawTracks()
    ctx.restore()
  }

  // 각 초점은 실제 선의 좌표를 공유한다. 변형 중에도 클릭 위치와 표시가 일치한다.
  function drawTracks() {
    const scale = Math.sqrt(unit)
    ctx.lineCap = 'round'
    ctx.globalCompositeOperation = 'source-over'
    for (let n = 0; n < tracks.length; n++) {
      const track = tracks[n],
        strength = intensity[n]
      const line = paths[track.line],
        at = track.knot * 2
      track.x = line[at]
      track.y = line[at + 1]
      if (strength < 0.002) continue
      ctx.strokeStyle = track.color
      for (let j = -3; j <= 3; j++) {
        const filament = paths[track.line + j]
        ctx.lineWidth = (j === 0 ? 1.75 : 0.95) / scale
        ctx.globalAlpha =
          strength * (j === 0 ? 0.95 : 0.62 - 0.095 * Math.abs(j))
        ctx.beginPath()
        ctx.moveTo(filament[0], filament[1])
        for (let i = 2; i < filament.length; i += 2)
          ctx.lineTo(filament[i], filament[i + 1])
        ctx.stroke()
      }
      const elapsed = clock - pulse
      if (n === active && elapsed >= 0 && elapsed < 3.6) {
        for (const dir of [-1, 1]) {
          const head = track.knot + dir * elapsed * 0.22 * N
          for (let tail = 0; tail < 14; tail++) {
            const a = Math.round(head) - dir * tail
            const b = a - dir
            if (a < 1 || a >= N || dir * (a - track.knot) <= 0) continue
            ctx.globalAlpha = strength * (1 - tail / 14)
            ctx.lineWidth = (4 - tail * 0.2) / scale
            ctx.beginPath()
            ctx.moveTo(line[2 * a], line[2 * a + 1])
            ctx.lineTo(line[2 * b], line[2 * b + 1])
            ctx.stroke()
          }
        }
      }
    }
    for (let n = 0; n < tracks.length; n++) {
      const { x, y, color } = tracks[n]
      const strength = intensity[n]
      const radius = (5 + strength * 4) / unit
      ctx.globalAlpha = 1
      ctx.fillStyle = '#100f23'
      ctx.strokeStyle = color
      ctx.lineWidth = (1.25 + strength * 0.6) / unit
      ctx.beginPath()
      ctx.arc(x, y, radius, 0, PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.arc(x, y, radius * 0.52, 0, PI * 2)
      ctx.fill()
      if (strength > 0.01) {
        ctx.globalAlpha = strength * 0.58
        ctx.lineWidth = 1 / unit
        ctx.beginPath()
        ctx.arc(x, y, radius + 5 / unit, 0, PI * 2)
        ctx.stroke()
      }
    }
  }
  function isPlaying() {
    return run && !document.hidden && !blocked && inView
  }
  function loop(now: number) {
    if (!isPlaying()) return
    const dt = Math.max(0, Math.min(0.04, (now - last) / 1000))
    last = now
    clock += dt
    const ease = 1 - Math.exp(-dt * 10)
    px += (tx - px) * ease
    py += (ty - py) * ease
    hover += ((inside ? 1 : 0) - hover) * ease
    for (let i = 0; i < intensity.length; i++)
      intensity[i] += ((i === active ? 1 : 0) - intensity[i]) * ease
    render()
    frame = requestAnimationFrame(loop)
  }
  function syncFrame() {
    cancelAnimationFrame(frame)
    if (isPlaying()) {
      last = performance.now()
      frame = requestAnimationFrame(loop)
    }
  }
  function snapToSelection() {
    pulse = -10
    intensity.fill(0)
    intensity[active] = 1
    render()
  }
  function play(on: boolean) {
    run = on
    hover = 0
    if (!run) snapToSelection()
    syncFrame()
  }
  function selectPath(index: number) {
    if (!Number.isInteger(index) || index < 0 || index >= tracks.length) return
    active = index
    source = tracks[index].knot / N
    if (isPlaying()) pulse = clock
    else snapToSelection()
  }
  function locate(e: MouseEvent) {
    const r = art.getBoundingClientRect()
    tx = (e.clientX - r.left - ox) / unit
    ty = (e.clientY - r.top - oy) / unit
    if (!inside && hover < 0.01) {
      px = tx
      py = ty
    }
  }
  art.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'touch') {
        locate(e)
        inside = true
      }
    },
    { signal },
  )
  for (const event of ['pointercancel', 'pointerleave'])
    art.addEventListener(
      event,
      () => {
        inside = false
      },
      { signal },
    )
  art.addEventListener(
    'click',
    (e) => {
      let index = (active + 1) % tracks.length
      if (e.detail) {
        locate(e)
        let min = Infinity
        tracks.forEach(({ x, y }, i) => {
          const distance = (x - tx) ** 2 + (y - ty) ** 2
          if (distance < min) {
            min = distance
            index = i
          }
        })
      }
      onChoose(index)
    },
    { signal },
  )
  document.addEventListener('visibilitychange', syncFrame, { signal })
  const visibility = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting
    syncFrame()
  })
  const size = new ResizeObserver(resize)
  visibility.observe(art)
  size.observe(art)
  resize()
  return {
    selectPath,
    play,
    block(value: boolean) {
      blocked = value
      syncFrame()
    },
    destroy() {
      run = false
      events.abort()
      visibility.disconnect()
      size.disconnect()
      cancelAnimationFrame(frame)
    },
  }
}
