import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, test, vi } from 'vitest'
import ctfPlate from './assets/plate1.svg'
import { HomePage } from './HomePage'
import { fetchRecentAlbums } from './api'
import { fetchRecentNotices } from './notices'

vi.mock('./api')
vi.mock('./notices')
vi.mock('../../lib/useAuth', () => ({
  useAuth: () => ({ session: null, restoring: false }),
}))

const empty = { content: [], page: 0, size: 4, totalElements: 0, totalPages: 0 }

function home() {
  render(
    <MemoryRouter>
      <HomePage />
    </MemoryRouter>,
  )
}

afterEach(() => vi.resetAllMocks())

test('활동을 선택하면 도판과 제목이 바뀌고 두 선택 영역이 함께 이동한다', async () => {
  vi.mocked(fetchRecentAlbums).mockResolvedValue(empty)
  vi.mocked(fetchRecentNotices).mockResolvedValue([])
  home()
  expect(await screen.findByText('아직 공지가 없습니다.')).toBeDefined()
  expect(screen.getByText('아직 앨범이 없습니다.')).toBeDefined()
  const rail = within(screen.getByRole('group', { name: '네트워크 활동 선택' }))
  const picks = within(screen.getByRole('group', { name: '대표 활동 선택' }))
  const ctf = rail.getByRole('button', { name: 'CTF' })
  expect(
    screen.getByRole('button', { name: /^Pwnable 스터디\s*활동 보기/ }),
  ).toBeDefined()
  fireEvent.click(ctf)
  expect(
    screen.getByRole('button', { name: /^대학 연합 CTF\s*활동 보기/ }),
  ).toBeDefined()
  expect(screen.getByAltText('').getAttribute('src')).toBe(ctfPlate)
  expect(picks.getByRole('button', { pressed: true }).textContent).toContain(
    'CTF',
  )
  fireEvent.keyDown(ctf, { key: 'ArrowRight' })
  expect(
    screen.getByRole('button', { name: /^세미나\s*활동 보기/ }),
  ).toBeDefined()
  expect(
    screen.queryByText(/스택 프레임|두 가지 풀이 순서|main이 실행/),
  ).toBeNull()
  expect(rail.getByRole('button', { pressed: true }).textContent).toBe('세미나')
  fireEvent.click(picks.getByRole('button', { name: /Pwnable/ }))
  expect(rail.getByRole('button', { pressed: true }).textContent).toBe(
    'Pwnable',
  )
})

test('공지 요청이 실패해도 앨범과 갤러리 이동은 유지된다', async () => {
  vi.mocked(fetchRecentAlbums).mockResolvedValue({
    ...empty,
    content: [
      {
        id: 1,
        title: '정기 모임',
        eventDate: '2026-10-01',
        coverPhotoUrl: null,
        photoCount: 3,
      },
    ],
    totalElements: 1,
    totalPages: 1,
  })
  vi.mocked(fetchRecentNotices).mockRejectedValue(new Error())
  home()
  expect((await screen.findByRole('alert')).textContent).toContain(
    '공지를 불러오지 못했습니다',
  )
  expect(
    screen.getByRole('link', { name: /정기 모임/ }).getAttribute('href'),
  ).toBe('/gallery?album=1')
  expect(fetchRecentAlbums).toHaveBeenCalledWith(4)
})

test('앨범 요청이 실패해도 공지 상세와 동아리 소개 링크는 유지된다', async () => {
  vi.mocked(fetchRecentAlbums).mockRejectedValue(new Error())
  vi.mocked(fetchRecentNotices).mockResolvedValue([
    { id: 37, title: '세미나 일정', createdAt: '2026-10-01T00:00:00Z' },
  ])
  home()
  expect((await screen.findByRole('alert')).textContent).toContain(
    '앨범을 불러오지 못했습니다',
  )
  expect(
    screen.getByRole('link', { name: /세미나 일정/ }).getAttribute('href'),
  ).toBe('/notice/37')
  expect(
    screen.getByRole('link', { name: '동아리 소개' }).getAttribute('href'),
  ).toBe('/about')
})
