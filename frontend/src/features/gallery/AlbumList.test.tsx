import { render, screen, fireEvent } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { AlbumList } from './AlbumList'
import type { AlbumSummary } from './types'

const albums: AlbumSummary[] = [
  {
    id: 12,
    title: '10월 정기 세미나',
    eventDate: '2026-10-18',
    coverPhotoUrl: 'https://example.com/12.jpg',
    photoCount: 12,
    createdAt: '2026-10-19T09:00:00Z',
  },
  {
    id: 7,
    title: '9월 MT',
    eventDate: '2026-09-20',
    coverPhotoUrl: 'https://example.com/7.jpg',
    photoCount: 3,
    createdAt: '2026-09-21T09:00:00Z',
  },
]

test('앨범이 없으면 빈 목록 안내가 보인다', () => {
  render(<AlbumList albums={[]} onSelect={() => {}} />)

  expect(screen.getByText('아직 올라온 앨범이 없어요.')).toBeDefined()
})

test('앨범을 받은 순서대로 보여 준다', () => {
  render(<AlbumList albums={albums} onSelect={() => {}} />)

  const items = screen.getAllByRole('listitem') // <li>를 전부 찾기
  expect(items).toHaveLength(2)
  expect(items[0].textContent).toContain('10월 정기 세미나')
  expect(items[1].textContent).toContain('9월 MT')
})

test('각 사진 더미를 포인터와 키보드로 선택하면 해당 앨범이 열린다', () => {
  const open = vi.fn()
  render(<AlbumList albums={albums} onSelect={open} />)
  const [one, two] = screen.getAllByRole('button')
  fireEvent.pointerEnter(two)
  expect(two.querySelector('img')?.src).toBe(albums[1].coverPhotoUrl)
  fireEvent.click(two)
  expect(open).toHaveBeenCalledWith(7)
  one.focus()
  expect(document.activeElement).toBe(one)
  fireEvent.click(one)
  expect(open).toHaveBeenLastCalledWith(12)
})

test('표지 요청이 실패해도 날짜가 보이고 상세로 이동할 수 있다', () => {
  const open = vi.fn()
  render(<AlbumList albums={albums} onSelect={open} />)
  const first = screen.getAllByRole('button')[0]
  fireEvent.error(first.querySelector('img')!)
  expect(first.textContent).toContain('10.18')
  fireEvent.click(first)
  expect(open).toHaveBeenCalledWith(12)
})

test('사진 보기에서는 박스가 있는 첫 사진을 관찰해 미리보기를 요청한다', () => {
  let fire: (el: Element) => void = () => {}
  const observed: Element[] = []
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(cb: IntersectionObserverCallback) {
        fire = (el) =>
          cb(
            [{ isIntersecting: true, target: el } as IntersectionObserverEntry],
            this as unknown as IntersectionObserver,
          )
      }
      observe(el: Element) {
        observed.push(el)
      }
      unobserve() {}
      disconnect() {}
    },
  )
  const preview = vi.fn()
  render(
    <AlbumList albums={albums} flat preview={preview} onSelect={() => {}} />,
  )
  expect(observed.map((el) => el.tagName)).toEqual(['BUTTON', 'BUTTON'])
  expect(preview).not.toHaveBeenCalled()
  fire(observed[1])
  expect(preview).toHaveBeenCalledWith(7)
  vi.unstubAllGlobals()
})
