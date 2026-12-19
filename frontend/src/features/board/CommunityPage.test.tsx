import { render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { MemberBoard } from './MemberBoard'

vi.mock('../../lib/useAuth', () => ({
  useAuth: () => ({ session: { user: { id: 1, role: 'MEMBER' } } }),
}))
vi.mock('./memberApi', () => ({
  recent: vi.fn(async () => []),
  list: vi.fn(async () => ({
    content: [],
    page: 0,
    totalPages: 0,
    totalElements: 0,
  })),
}))

import { Community } from './Community'
test('자유게시판 글쓰기는 피드 필터와 분리해 제목 옆에 둔다', async () => {
  render(<MemberBoard view={Community} section="FREE" />)
  await screen.findByText('아직 글이 없습니다.')
  const heading = screen.getByRole('heading', { name: '자유게시판' })
  const write = screen.getByRole('button', { name: '글쓰기' })
  expect(write.parentElement).toBe(heading.parentElement)
})
