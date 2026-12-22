import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { useReflow } from './useReflow'

// jsdom은 배치를 계산하지 않으므로 data-id마다 세로 위치를 정해 준다.
let top: Record<string, number> = {}
const animate = vi.fn()

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: HTMLElement) {
      const id = this.dataset.id
      return {
        left: 0,
        top: id ? top[id] : 0,
        width: id ? 10 : 0,
      } as DOMRect
    },
  )
  HTMLElement.prototype.animate = animate
})

afterEach(() => {
  vi.restoreAllMocks()
  animate.mockReset()
  delete (HTMLElement.prototype as Partial<HTMLElement>).animate
})

function List({ ids, order }: { ids: string[]; order: string }) {
  const root = useReflow<HTMLUListElement>('[data-id]', order)
  return (
    <ul ref={root}>
      {ids.map((id) => (
        <li key={id} data-id={id} />
      ))}
    </ul>
  )
}

test('순서가 바뀌면 직전 자리에서 새 자리로 움직인다', () => {
  top = { a: 0, b: 10 }
  const { rerender } = render(<List ids={['a', 'b']} order="a,b" />)
  top = { b: 0, a: 10 }
  rerender(<List ids={['b', 'a']} order="b,a" />)
  expect(animate).toHaveBeenCalledTimes(2)
})

test('쪽만 넘긴 뒤 목록이 바뀌면 앞 쪽에서 잰 좌표로 움직이지 않는다', () => {
  top = { a: 0, b: 10, c: 0, d: 10 }
  const { rerender } = render(<List ids={['a', 'b']} order="a,b,c,d" />)
  rerender(<List ids={['c', 'd']} order="a,b,c,d" />)
  top = { b: 0 }
  rerender(<List ids={['b']} order="b" />)
  expect(animate).not.toHaveBeenCalled()
})

test('창 크기가 바뀐 뒤에는 그 전 좌표에서 움직이지 않는다', () => {
  top = { a: 0, b: 10 }
  const { rerender } = render(<List ids={['a', 'b']} order="a,b" />)
  top = { a: 0, b: 20 }
  act(() => {
    window.dispatchEvent(new Event('resize'))
  })
  top = { b: 0, a: 20 }
  rerender(<List ids={['b', 'a']} order="b,a" />)
  expect(animate).not.toHaveBeenCalled()
})
