import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { MemberBoard } from './MemberBoard'
import { list } from './memberApi'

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

import { Library } from './Library'
test('자료 올리기는 제목 행에 두고 서가 탐색 영역과 분리한다', async () => {
  render(<MemberBoard view={Library} section="ARCHIVE" />)
  const heading = screen.getByRole('heading', { name: '자료게시판' })
  const upload = screen.getByRole('button', { name: '자료 올리기' })
  expect(upload.parentElement).toBe(heading.parentElement)
  const shelf = screen.getByRole('region', { name: '디지털 서가' })
  expect(shelf.contains(upload)).toBe(false)
  const spine = within(shelf).getByRole('button', { name: '책등 보기' })
  fireEvent.click(spine)
  expect(spine.getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(within(shelf).getByRole('button', { name: '저장함' }))
  await screen.findByText('저장한 항목이 없습니다.')
  expect(list).toHaveBeenLastCalledWith('ARCHIVE', 0, '저장함', '')
  expect(upload.parentElement).toBe(heading.parentElement)
})

test('검색어가 바뀌면 마지막 검색어로 자료를 찾는다', async () => {
  render(<MemberBoard view={Library} section="ARCHIVE" />)
  const input = screen.getByRole('searchbox')
  fireEvent.change(input, { target: { value: '회' } })
  fireEvent.change(input, { target: { value: '회고' } })
  await screen.findByText('검색 결과가 없습니다.')
  expect(list).toHaveBeenLastCalledWith('ARCHIVE', 0, '전체', '회고')
  expect(list).not.toHaveBeenCalledWith('ARCHIVE', 0, '전체', '회')
})
