import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { MemberBoard } from './MemberBoard'
import { list } from './memberApi'

vi.mock('../../lib/useAuth', () => ({
  useAuth: () => ({ session: { user: { id: 1, role: 'MEMBER' } } }),
}))
vi.mock('./memberApi', () => ({ list: vi.fn() }))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

async function openSecondPage(totalPages: number) {
  vi.stubGlobal('scrollTo', vi.fn())
  const empty = { content: [], totalElements: 0 }
  vi.mocked(list)
    .mockResolvedValueOnce({ ...empty, page: 0, totalPages: 2 })
    .mockResolvedValueOnce({ ...empty, page: 1, totalPages })
    .mockResolvedValueOnce({ ...empty, page: 0, totalPages: 1 })
  render(<MemberBoard section="FREE" view={({ children }) => children} />)
  fireEvent.click(await screen.findByRole('button', { name: '다음' }))
}

test('마지막 페이지가 비어 있어도 로딩을 끝내고 빈 상태를 표시한다', async () => {
  await openSecondPage(2)
  expect(await screen.findByText('아직 글이 없습니다.')).toBeDefined()
  expect(screen.getByText('2 / 2')).toBeDefined()
  expect(list).toHaveBeenCalledTimes(2)
})

test('페이지 수가 줄어들었으면 남은 마지막 페이지를 다시 조회한다', async () => {
  await openSecondPage(1)
  expect(await screen.findByText('아직 글이 없습니다.')).toBeDefined()
  await waitFor(() => expect(list).toHaveBeenCalledTimes(3))
  expect(list).toHaveBeenLastCalledWith('FREE', 0, '전체', '')
})
