// 표지와 책등에서 같은 번호를 그린다. 좌표는 중심을 원점으로 하는 정규화 공간이다.
export const patterns = [
  '궤도',
  '파동',
  '음영 격자',
  '이중 나선',
  '등고선',
  '접힌 면',
  '꽃잎',
  '원근 터널',
  '부채',
  '직조',
  '행성',
  '동심 마름모',
  '조개',
  '별자리',
  '뫼비우스',
  '계단',
] as const

export function geometry(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  id: number,
  p: number,
) {
  const { sin, cos, PI } = Math
  const n = id % patterns.length,
    tau = PI * 2
  const size = Math.min(w, h) * 0.43
  g.save()
  g.scale(size, size)
  g.rotate(((id % 7) - 3) * 0.09 + p * 0.14)
  g.lineWidth = 1 / size
  const seed = (id * 0.389) % 1
  const count = [
    44, 56, 25, 34, 36, 45, 34, 33, 62, 54, 40, 26, 39, 27, 50, 32,
  ][n]
  for (let j = 0; j < count; j++) {
    const u = j / (count - 1),
      a = u * tau + p * 0.48 + seed,
      x = u * 2 - 1
    g.beginPath()
    switch (n) {
      case 0:
        g.ellipse(
          0.34 * cos(a),
          0.34 * sin(a),
          0.94,
          0.34,
          a * 0.5 + p * 0.25,
          0,
          tau,
        )
        break
      case 1:
        for (let k = -64; k <= 64; k++) {
          const v = k / 48
          g.lineTo(
            v,
            x * 0.75 + 0.42 * cos(4 * v + 4 * u + p) * Math.exp(-v * v),
          )
        }
        break
      case 2:
        for (let k = 0; k < 25; k++) {
          const v = k / 12 - 1,
            r = Math.hypot(x, v)
          g.moveTo(x, v)
          g.arc(x, v, 0.009 + 0.032 * (0.5 + 0.5 * sin(10 * r + p * 2)), 0, tau)
        }
        g.fill()
        continue
      case 3: {
        const y = 0.66 * sin(a * 1.6 + p)
        g.ellipse(x, y, 0.18, 0.26, a, 0, tau)
        g.moveTo(x, y)
        g.lineTo(x, -y)
        g.ellipse(x, -y, 0.18, 0.26, -a, 0, tau)
        break
      }
      case 4:
        for (let k = 0; k <= 100; k++) {
          const v = (k * PI) / 50,
            r =
              (0.12 + u) *
              (0.88 + 0.17 * sin(3 * v + 2 * u + p) + 0.08 * cos(5 * v - u))
          g.lineTo(r * cos(v), r * sin(v))
        }
        break
      case 5:
        g.moveTo(-1.22, x)
        g.lineTo(-0.32 + 0.28 * sin(a), -0.8 + x * 0.44)
        g.lineTo(0.35 + 0.15 * cos(a), 0.81 + x * 0.3)
        g.lineTo(1.2, x)
        break
      case 6:
        g.ellipse(
          0.52 * cos(a),
          0.52 * sin(a),
          0.66,
          0.22,
          a + 0.55 + p * 0.45,
          0,
          tau,
        )
        break
      case 7:
      case 11: {
        const d = 0.1 + u
        g.save()
        g.translate(
          n === 7 ? 0.4 * cos(a * 0.56) : 0,
          n === 7 ? 0.24 * sin(a) : 0,
        )
        g.rotate(n === 7 ? u + p * 0.6 : PI / 4)
        g.rect(-d, -d, d * 2, d * 2)
        g.restore()
        break
      }
      case 8:
        g.moveTo(-1, 0.71)
        g.quadraticCurveTo(
          0.2,
          x * 2,
          1.18 * cos(a * 0.35),
          -0.98 * sin(a * 0.44),
        )
        break
      case 9:
        for (let k = -42; k <= 42; k++) {
          const v = k / 36
          g.lineTo(v + 0.12 * sin(4 * x + p), x + 0.17 * sin(8 * v + 4 * x + p))
        }
        break
      case 10:
        g.ellipse(
          0,
          x * 0.87,
          0.96 * Math.sqrt(1 - x * x),
          0.2 * Math.sqrt(1 - x * x),
          x * 0.38 + p * 0.18,
          0,
          tau,
        )
        break
      case 12:
        g.ellipse(
          u * cos(a),
          u * sin(a),
          0.08 + 0.55 * u,
          0.04 + 0.24 * u,
          a * 0.8,
          0,
          tau,
        )
        break
      case 13:
        g.moveTo(cos(a), sin(a))
        g.lineTo(cos(a * 3 + p), sin(a * 3 + p))
        g.lineTo(0.65 * cos(2 * a), 0.65 * sin(2 * a))
        break
      case 14:
        for (let k = 0; k <= 120; k++) {
          const v = (k * tau) / 120,
            r = 0.85 + 0.46 * x * cos(v * 0.5 + p)
          g.lineTo(r * cos(v), r * sin(v) * 0.6 + 0.48 * x * sin(v * 0.5 + p))
        }
        break
      default:
        g.moveTo(-1, x)
        g.lineTo(x * 0.4, x)
        g.lineTo(x * 0.4, x - 0.48)
        g.lineTo(1.12, x - 0.48)
    }
    g.stroke()
  }
  g.restore()
}
