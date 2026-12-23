import { geometry } from './geometry'
export type PosterSource = { id: number; title: string; createdAt: string }

export function category(title: string) {
  if (/세미나|발표|합평|라이트업|write.?up|회고|강연/i.test(title))
    return '세미나'
  if (/ctf|대회|본선|예선/i.test(title)) return '대회'
  if (/모집|스터디|신입|멘토링|지원|pwnable/i.test(title)) return '모집'
  return '운영'
}

const artwork = import.meta.glob<string>(
  '../assets/notices/*.{webp,jpg,jpeg,png}',
  { eager: true, import: 'default' },
)
const lookup = new Map(
  Object.entries(artwork).map(([file, url]) => [
    Number(file.split('/').pop()?.split('.')[0]),
    url,
  ]),
)
export function posterImage(id: number) {
  return lookup.get(id)
}
export function palette({ id, title }: PosterSource) {
  if (posterImage(id)) return 1
  switch (category(title)) {
    case '모집':
      return 0
    case '대회':
      return 1
    case '세미나':
      return /라이트업|합평|write.?up/i.test(title) ? 4 : 2
    default:
      return [3, 5, 6][id % 3]
  }
}

const { cos, sin, PI } = Math
export function paint(
  c: HTMLCanvasElement,
  notice: PosterSource,
  p = 0,
  open = 0,
  varied = false,
) {
  const { id, title } = notice
  const type = category(title)
  const i = id % 3
  const seed = (id * 0.61803398875) % 1
  paintPattern(c, {
    type,
    variant: i,
    phase: p + seed * 0.9,
    open,
    seed,
    pause: /휴식|휴무|방학|중단/.test(title),
    geometryIndex:
      (varied || type === '운영') && id % 5 !== 0
        ? Math.floor(id / 5) * 4 + (id % 5) - 1
        : undefined,
  })
}

export function paintPattern(
  c: HTMLCanvasElement,
  {
    type,
    variant: i,
    phase: p,
    open = 0,
    seed = 0.5,
    pause = false,
    geometryIndex,
  }: {
    type: ReturnType<typeof category>
    variant: number
    phase: number
    open?: number
    seed?: number
    pause?: boolean
    geometryIndex?: number
  },
) {
  const g = c.getContext('2d'),
    w = c.clientWidth,
    h = c.clientHeight
  if (!g || !w || !h) return
  if (c.width !== 2 * w || c.height !== 2 * h) {
    c.width = w * 2
    c.height = h * 2
  }
  g.setTransform(2, 0, 0, 2, w, h)
  g.clearRect(-w / 2, -h / 2, w, h)
  const ink = getComputedStyle(c).getPropertyValue('--print')
  g.strokeStyle = g.fillStyle = ink
  g.lineWidth = 1

  if (geometryIndex !== undefined) {
    geometry(g, w, h, geometryIndex, p)
    return
  }
  if (type === '모집') {
    const R = Math.min(w, h) * 0.144
    const smooth = (x: number) => x * x * (3 - 2 * x),
      clamp = (x: number) => Math.max(0, Math.min(1, x))
    const strips = []
    const turn = -0.36 + p * 0.22 + seed * 0.15
    // 양 끝이 먼저 펼쳐지고 중앙이 뒤따라오도록 위치마다 시작 시점을 달리한다.
    function point(u: number) {
      const t = u * PI * 2 + 0.9
      let x = sin(t) + 2 * sin(2 * t),
        y = cos(t) - 2 * cos(2 * t)
      const a = smooth(clamp((open - 0.21 * sin(PI * u)) / 0.79))
      const wave = (u - 0.5) * PI * 2
      const X = (u - 0.5) * w * 1.18 + R * 1.18 * sin(2 * wave + 0.28)
      const Y = R * (1.54 * sin(wave + 0.5) + 0.52 * cos(2 * wave - 0.7))
      return [
        (x * cos(turn) - y * sin(turn)) * R * (1 - a) + X * a,
        (y * cos(turn) + x * sin(turn)) * R * (1 - a) + Y * a,
        -sin(3 * t) * (1 - a) + a * cos(wave + 0.3),
      ]
    }
    const N = 230
    let prev = point(-1 / N),
      now = point(0)
    for (let j = 0; j <= N; j++) {
      let next = point((j + 1) / N)
      const [x, y, z] = now,
        angle = Math.atan2(next[1] - prev[1], next[0] - prev[0])
      strips.push({
        x,
        y,
        z,
        angle,
        depth: (Math.abs(next[2] - prev[2]) * N) / 12,
      })
      prev = now
      now = next
    }
    strips.sort((a, b) => a.z - b.z)
    g.fillStyle = ink
    g.strokeStyle = getComputedStyle(c).getPropertyValue('--thread')
    g.lineWidth = Math.max(0.48, R * 0.012)
    for (const { x, y, angle, depth } of strips) {
      g.beginPath()
      g.ellipse(
        x,
        y,
        R * (0.72 + 0.075 * open),
        R * (0.08 + 0.21 * depth),
        angle + PI / 2,
        0,
        2 * PI,
      )
      g.fill()
      g.stroke()
    }
  } else if (type === '대회') {
    g.rotate(-0.33)
    const unit = Math.min(w / 26, h / 17)
    for (let y = -9; y < 9; y++)
      for (let x = -12; x < 12; x++) {
        if ((x + y) % 2) continue
        g.beginPath()
        for (const [u, v] of [
          [x, y],
          [x + 1, y],
          [x + 1, y + 1],
          [x, y + 1],
        ]) {
          g.lineTo(
            unit * (u + 1.3 * cos(v * 0.26 + p)),
            unit * (v + 2.4 * sin(u * 0.29 + v * 0.1 + p * 1.5)),
          )
        }
        g.fill()
      }
  } else if (type === '운영') {
    g.rotate(pause ? -0.22 : 0.04)
    for (let j = 0; j < 27; j++) {
      g.rotate((pause ? -0.025 : 0.034 + seed * 0.026) + p * 0.006)
      const d = 5 + (j * h) / 44
      if (pause) {
        g.strokeRect(-d, -d, d * 0.83, 2 * d)
        g.strokeRect(d * 0.17, -d, d * 0.83, 2 * d)
      } else g.strokeRect(-d, -d, d * 2, d * 2)
    }
  } else {
    const slope = i === 2 ? -0.65 : i === 0 ? 0.47 : -0.15
    g.rotate(slope)
    for (let j = 0; j < 60; j++) {
      g.beginPath()
      for (let k = -65; k <= 65; k++) {
        const u = k / 65
        const a =
          i === 1
            ? 0.23 * sin(9 * u + p + j * 0.085)
            : i === 0
              ? 0.28 * cos(10 * u - j * 0.07 + p)
              : 0.32 * cos(u * 6 + j * 0.05 + p * 1.4)
        g.lineTo(u * w * 0.8, h * ((j - 30) / 53 + a * Math.exp(-u * u * 4)))
      }
      g.stroke()
    }
  }
}
