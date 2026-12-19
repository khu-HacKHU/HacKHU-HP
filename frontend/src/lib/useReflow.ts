import { useRef, useLayoutEffect } from 'react'

// 겹치는 항목만 직전 좌표에서 새 자리로 이동한다. 스크롤은 계산에서 제외한다.
export function useReflow<T extends HTMLElement>(
  selector: string,
  order: string,
) {
  const root = useRef<T>(null)
  const previous = useRef(new Map<string, { x: number; y: number }>())
  useLayoutEffect(() => {
    const box = root.current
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
      next.set(key, { x, y })
      if (!old || !r.width || (old.x === x && old.y === y)) return
      el.animate?.(
        [
          { translate: old.x - x + 'px ' + (old.y - y) + 'px' },
          { translate: '0px 0px' },
        ],
        { duration: 300, easing: 'cubic-bezier(.22,.75,.18,1)' },
      )
    })
    previous.current = next
  }, [selector, order])
  return root
}
