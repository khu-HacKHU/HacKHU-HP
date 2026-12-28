import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { ApiError } from '../../lib/api'
import { list, recent, reply } from './memberApi'
import { MemberBoard } from './MemberBoard'

vi.mock('../../lib/useAuth', () => ({
  useAuth: () => ({ session: { user: { id: 1, role: 'MEMBER' } } }),
}))
vi.mock('./memberApi', async (load) => ({
  ...(await load<typeof import('./memberApi')>()),
  fetchReplies: vi.fn(async () => []),
  reply: vi.fn(async () => ({})),
  recent: vi.fn(async () => []),
  list: vi.fn(async () => ({
    content: [],
    page: 0,
    totalPages: 0,
    totalElements: 0,
  })),
}))

import { Community } from './Community'
afterEach(() => {
  vi.resetAllMocks()
})

test('자유게시판 글쓰기는 피드 필터와 분리해 제목 옆에 둔다', async () => {
  render(<MemberBoard view={Community} section="FREE" />)
  await screen.findByText('아직 글이 없습니다.')
  const heading = screen.getByRole('heading', { name: '자유게시판' })
  const write = screen.getByRole('button', { name: '글쓰기' })
  expect(write.parentElement).toBe(heading.parentElement)
})

const createdAt = '2026-11-07T09:30:00Z'
const page = {
  page: 0,
  totalPages: 1,
  totalElements: 2,
  content: [1, 2].map((id) => ({
    id,
    title: '글 ' + id,
    content: '본문',
    authorId: 1,
    name: '부원',
    createdAt,
    updatedAt: createdAt,
    liked: false,
    saved: false,
    likes: 0,
    replies: 0,
    choices: [],
  })),
}

async function openFeed() {
  vi.mocked(list).mockResolvedValueOnce(page)
  render(<MemberBoard view={Community} section="FREE" />)
  for (const button of await screen.findAllByText('답글 0'))
    fireEvent.click(button)
  return screen.getAllByLabelText('답글')
}

test.each([
  [false, false],
  [true, false],
  [false, true],
  [true, true],
])(
  '피드 갱신 실패 후 다시 시도해도 답글 초안과 안내가 남는다 (다른 글 등록 %s, JSON 오류 %s)',
  async (other, malformed) => {
    const [first, second] = await openFeed()
    vi.mocked(list)
      .mockRejectedValueOnce(
        malformed
          ? new SyntaxError('가상 응답 본문')
          : new ApiError(503, 'UNKNOWN', '일시 오류'),
      )
      .mockResolvedValueOnce(page)
    if (other) vi.mocked(reply).mockRejectedValueOnce(new TypeError())
    fireEvent.change(first, { target: { value: '첫 답글' } })
    fireEvent.click(screen.getAllByText('등록 ↑')[0])
    let notice: HTMLElement | undefined
    if (other) {
      notice = await screen.findByRole('alert')
      fireEvent.change(second, { target: { value: '등록' } })
      fireEvent.click(screen.getAllByText('등록 ↑')[1])
    } else {
      fireEvent.change(first, { target: { value: '다음 초안' } })
    }
    const retry = await screen.findByText('다시 시도')
    expect(screen.queryByText(/가상 응답 본문/)).toBeNull()
    const edit = screen.getAllByText<HTMLButtonElement>('수정')[0]
    expect(edit.disabled).toBe(true)
    expect(screen.getByLabelText<HTMLButtonElement>('글 1 저장').disabled).toBe(
      true,
    )
    expect(screen.getByDisplayValue(other ? '첫 답글' : '다음 초안')).toBe(
      first,
    )
    fireEvent.change(second, { target: { value: '다른 글 초안' } })
    fireEvent.click(retry)
    await waitFor(() => expect(screen.queryByText('다시 시도')).toBeNull())
    expect(screen.getByDisplayValue(other ? '첫 답글' : '다음 초안')).toBe(
      first,
    )
    expect(screen.getByDisplayValue('다른 글 초안')).toBe(second)
    expect(edit.disabled).toBe(false)
    expect(screen.getByLabelText<HTMLButtonElement>('글 1 저장').disabled).toBe(
      false,
    )
    if (other) expect(screen.getByRole('alert')).toBe(notice)
  },
)

test.each([401, 403, 404, 410])(
  '피드 조회가 HTTP %i로 실패하면 이전 글과 초안을 지운다',
  async (status) => {
    const [first] = await openFeed()
    fireEvent.change(first, { target: { value: '초안' } })
    vi.mocked(list).mockRejectedValueOnce(
      new ApiError(status, 'UNKNOWN', '조회 실패'),
    )
    fireEvent.click(screen.getAllByText('등록 ↑')[0])
    await screen.findByText('다시 시도')
    expect(screen.queryByText('글 1')).toBeNull()
    expect(screen.queryAllByLabelText('답글')).toHaveLength(0)
    expect(screen.queryByRole('complementary')).toBeNull()
  },
)

test('내 글을 불러오는 동안과 완료 후에도 같은 필터에 초점이 남는다', async () => {
  vi.mocked(recent).mockResolvedValueOnce([
    {
      id: 1,
      postId: 1,
      name: '부원',
      authorId: 1,
      content: '이전 답글',
      createdAt,
      editedAt: null,
      adminEdited: false,
    },
  ])
  await openFeed()
  await screen.findByText('이전 답글')
  const mine = screen.getByText('내 글')
  mine.focus()
  fireEvent.click(mine)
  expect(document.activeElement).toBe(mine)
  expect(screen.queryByRole('article')).toBeNull()
  expect(screen.queryByRole('complementary')).toBeNull()
  await screen.findByText('아직 글이 없습니다.')
  expect(document.activeElement).toBe(mine)
  expect(screen.queryByText('이전 답글')).toBeNull()
})

test('탭 조회 실패와 재시도 이후에도 사용자가 옮긴 초점을 유지한다', async () => {
  await openFeed()
  vi.mocked(list)
    .mockRejectedValueOnce(new TypeError())
    .mockResolvedValueOnce(page)
  const mine = screen.getByText('내 글')
  mine.focus()
  fireEvent.click(mine)
  const retry = await screen.findByText('다시 시도')
  expect(document.activeElement).toBe(mine)
  expect(screen.queryByRole('complementary')).toBeNull()
  fireEvent.click(retry)
  const saved = screen.getByText('저장한 글')
  saved.focus()
  await screen.findAllByText('답글 0')
  expect(document.activeElement).toBe(saved)
  expect(screen.getByText('내 글')).toBe(mine)
})
