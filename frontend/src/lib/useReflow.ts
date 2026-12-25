import { useRef, useEffect, useLayoutEffect } from 'react'

// 겹치는 항목만 직전 좌표에서 새 자리로 이동한다. 스크롤은 계산에서 제외한다.
export function useReflow<T extends HTMLElement>(
  selector: string,
  order: string,
) {
  const root = useRef<T>(null)
  const previous = useRef(new Map<string, { x: number; y: number }>())
  const last = useRef(order)
  // 창 크기가 바뀌면 배치가 달라지므로 그 전에 잰 좌표에서 날아오지 않게 버린다.
  useEffect(() => {
    const clear = () => {
      previous.current = new Map()
    }
    addEventListener('resize', clear)
    return () => removeEventListener('resize', clear)
  }, [])
  // 렌더마다 다시 잰다. 쪽 넘김처럼 order가 그대로인 변화 뒤에도 옛 좌표가 남지 않게 하고, 움직임은 order가 바뀔 때만 준다.
  useLayoutEffect(() => {
    const box = root.current
    const moved = last.current !== order
    last.current = order
    if (!box || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
      return
    const next = new Map<string, { x: number; y: number }>()
    const origin = box.getBoundingClientRect()
    box.querySelectorAll<HTMLElement>(selector).forEach((el) => {
      const key = el.dataset.id!
      const r = el.getBoundingClientRect()
      const x = r.left - origin.left + box.scrollLeft,
        y = r.top - origin.top + box.scrollTop
      const old = previous.current.get(key)
      // 움직이는 중에 잰 좌표에는 translate가 섞여 있으니 직전 좌표를 그대로 둔다.
      if (!moved && old && el.getAnimations?.().length) {
        next.set(key, old)
        return
      }
      next.set(key, { x, y })
      if (!moved || !old || !r.width || (old.x === x && old.y === y)) return
      el.animate?.(
        [
          { translate: old.x - x + 'px ' + (old.y - y) + 'px' },
          { translate: '0px 0px' },
        ],
        { duration: 300, easing: 'cubic-bezier(.22,.75,.18,1)' },
      )
    })
    previous.current = next
  })
  return root
}
