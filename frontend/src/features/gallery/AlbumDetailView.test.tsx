import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { AlbumDetailView } from './AlbumDetailView'
import type { AlbumDetail } from './types'

const album: AlbumDetail = {
  id: 12,
  title: '10월 정기 세미나',
  eventDate: '2026-10-18',
  canDelete: false,
  photos: [
    { id: 102, url: 'https://example.com/102.jpg', order: 1 },
    { id: 101, url: 'https://example.com/101.jpg', order: 0 },
  ],
  createdAt: '2026-10-19T09:00:00Z',
}

test('제목, 활동 날짜와 사진이 order 순서대로 보인다', () => {
  render(<AlbumDetailView album={album} onBack={() => {}} />)

  expect(
    screen.getByRole('heading', { name: '10월 정기 세미나' }),
  ).toBeDefined()
  expect(screen.getByText('2026-10-18')).toBeDefined()
  const images = screen.getAllByRole('img')
  expect(images).toHaveLength(2)
  expect(images[0].getAttribute('src')).toBe('https://example.com/101.jpg')
  expect(images[1].getAttribute('src')).toBe('https://example.com/102.jpg')
})

test('목록으로 버튼을 누르면 onBack이 불린다', () => {
  const onBack = vi.fn()
  render(<AlbumDetailView album={album} onBack={onBack} />)

  fireEvent.click(screen.getByRole('button', { name: '목록으로' }))

  expect(onBack).toHaveBeenCalled()
})

test('canDelete가 false면 삭제 버튼이 보이지 않는다', () => {
  render(<AlbumDetailView album={album} onBack={() => {}} />)

  expect(screen.queryByRole('button', { name: '앨범 삭제' })).toBeNull()
})

test('삭제는 한 번 더 확인한 뒤에 불린다', () => {
  const onDelete = vi.fn()
  render(
    <AlbumDetailView
      album={{ ...album, canDelete: true }}
      onBack={() => {}}
      onDelete={onDelete}
    />,
  )

  fireEvent.click(screen.getByRole('button', { name: '앨범 삭제' }))
  expect(onDelete).not.toHaveBeenCalled() // 아직 확인을 안 했다

  fireEvent.click(screen.getByRole('button', { name: '삭제' }))
  expect(onDelete).toHaveBeenCalled()
})

test('확인에서 취소하면 삭제되지 않고 처음 상태로 돌아간다', () => {
  const onDelete = vi.fn()
  render(
    <AlbumDetailView
      album={{ ...album, canDelete: true }}
      onBack={() => {}}
      onDelete={onDelete}
    />,
  )

  fireEvent.click(screen.getByRole('button', { name: '앨범 삭제' }))
  fireEvent.click(screen.getByRole('button', { name: '취소' }))

  expect(onDelete).not.toHaveBeenCalled()
  expect(screen.getByRole('button', { name: '앨범 삭제' })).toBeDefined()
})

test('삭제하는 중에는 확인 버튼을 누를 수 없다', () => {
  render(
    <AlbumDetailView
      album={{ ...album, canDelete: true }}
      onBack={() => {}}
      onDelete={() => {}}
      deleting
    />,
  )

  fireEvent.click(screen.getByRole('button', { name: '앨범 삭제' }))

  expect(
    (screen.getByRole('button', { name: '삭제' }) as HTMLButtonElement)
      .disabled,
  ).toBe(true)
})

test('확인 단계로 바뀌면 삭제 버튼에 포커스가 간다', () => {
  render(
    <AlbumDetailView
      album={{ ...album, canDelete: true }}
      onBack={() => {}}
      onDelete={() => {}}
    />,
  )

  fireEvent.click(screen.getByRole('button', { name: '앨범 삭제' }))

  expect(document.activeElement).toBe(
    screen.getByRole('button', { name: '삭제' }),
  )
})
test('마지막 사진에서 다음 앨범 첫 사진으로 이동한다', () => {
  const onMove = vi.fn()
  const next = {
    ...album,
    id: 13,
    title: '다음 모임',
    photos: [{ id: 203, url: 'https://example.com/203.jpg', order: 0 }],
  }
  render(
    <AlbumDetailView
      album={album}
      index={1}
      next={next}
      onBack={() => {}}
      onMove={onMove}
    />,
  )
  fireEvent.click(screen.getByRole('button', { name: '다음 사진' }))
  expect(onMove).toHaveBeenCalledWith(13, 0)
})
test('이전 앨범으로 돌아가면 마지막 사진부터 보인다', () => {
  const onMove = vi.fn()
  const prev = {
    ...album,
    id: 9,
    photos: album.photos.map((p) => ({ ...p, id: p.id + 200 })),
  }
  render(
    <AlbumDetailView
      album={album}
      prev={prev}
      onBack={() => {}}
      onMove={onMove}
    />,
  )
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'ArrowLeft' })
  expect(onMove).toHaveBeenCalledWith(9, 1)
})
test('다음 사진은 오른쪽에서, 이전 사진은 왼쪽에서 중앙으로 들어온다', () => {
  const renderAt = (index: number) => (
    <AlbumDetailView album={album} index={index} onBack={() => {}} />
  )
  const { container, rerender, unmount } = render(renderAt(0))
  const x = () =>
    container.querySelector<HTMLElement>('[data-offset="0"]')!.style.transform
  rerender(renderAt(1))
  expect(x()).toMatch(/^translate3d\(88%/)
  unmount()
  const back = render(renderAt(1))
  back.rerender(renderAt(0))
  expect(
    back.container.querySelector<HTMLElement>('[data-offset="0"]')!.style
      .transform,
  ).toMatch(/^translate3d\(-88%/)
})

test('첫 사진으로 이동하면 비활성화되는 이전 버튼 대신 첫 썸네일에 포커스가 남는다', () => {
  const onMove = vi.fn()
  render(
    <AlbumDetailView
      album={album}
      index={1}
      onBack={() => {}}
      onMove={onMove}
    />,
  )
  const prev = screen.getByRole('button', { name: '이전 사진' })
  prev.focus()
  fireEvent.click(prev)
  expect(document.activeElement).toBe(
    screen.getByRole('button', { name: '1번째 사진' }),
  )
  expect(onMove).toHaveBeenCalledWith(12, 0)
})
test('사진이 없는 앨범에서는 이웃 앨범 사진이 보이지 않고 Home/End로 넘어가지 않는다', () => {
  const onMove = vi.fn()
  const other = { ...album, id: 13, title: '다음 모임' }
  render(
    <AlbumDetailView
      album={{ ...album, photos: [] }}
      prev={{ ...other, id: 9 }}
      next={other}
      onBack={() => {}}
      onMove={onMove}
    />,
  )
  expect(screen.queryAllByRole('img')).toHaveLength(0)
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Home' })
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'End' })
  expect(onMove).not.toHaveBeenCalled()
})
