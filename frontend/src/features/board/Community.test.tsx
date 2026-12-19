import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { Community } from './Community'
import { changeReply, fetchReplies, reply } from './memberApi'

vi.mock('./memberApi', async (load) => ({
  ...(await load<typeof import('./memberApi')>()),
  recent: async () => [],
  fetchReplies: vi.fn(),
  reply: vi.fn(),
  changeReply: vi.fn(),
}))

const createdAt = '2026-11-07T09:30:00Z'
const row = {
  id: 2,
  postId: 1,
  authorId: 7,
  name: '부원',
  createdAt,
  editedAt: null,
  adminEdited: false,
  content: '기존 답글',
}
async function openThread() {
  vi.mocked(fetchReplies).mockResolvedValue([row])
  const item = {
    id: 1,
    authorId: 7,
    name: '부원',
    title: '글',
    content: '본문',
    createdAt,
    updatedAt: createdAt,
    choices: [],
    saved: false,
    liked: false,
    replies: 1,
    likes: 0,
  }
  const actions = {
    busy: false,
    can: () => true,
    edit: vi.fn(),
    remove: vi.fn(),
    mark: vi.fn(),
    choose: vi.fn(),
    refresh: vi.fn(),
  }
  render(
    <Community actions={actions} items={[item]} focused jump={vi.fn()}>
      {null}
    </Community>,
  )
  await screen.findByText(row.content)
  return screen.getByLabelText<HTMLInputElement>('답글')
}

test.each(['', '다음 답글'])(
  '등록 응답 뒤 입력란에 남는 값은 "%s"다',
  async (next) => {
    vi.mocked(reply).mockResolvedValueOnce(row)
    const input = await openThread()
    fireEvent.change(input, { target: { value: '보낸 답글' } })
    const submit = screen.getByText<HTMLButtonElement>('등록 ↑')
    fireEvent.click(submit)
    expect(submit.disabled).toBe(true)
    if (next) fireEvent.change(input, { target: { value: next } })
    await waitFor(() =>
      expect(screen.getByText<HTMLButtonElement>('답글 수정').disabled).toBe(
        false,
      ),
    )
    expect(input.value).toBe(next)
  },
)

test('등록 실패 시 작성 중인 답글을 보존한다', async () => {
  vi.mocked(reply).mockRejectedValueOnce(new Error('등록 실패'))
  const input = await openThread()
  fireEvent.change(input, { target: { value: '원문' } })
  fireEvent.click(screen.getByText('등록 ↑'))
  await screen.findByRole('alert')
  expect(input.value).toBe('원문')
})

test('답글 수정 요청 중에는 변경과 취소를 잠그고 실패하면 다시 편집한다', async () => {
  vi.mocked(changeReply).mockRejectedValueOnce(new Error('저장 실패'))
  await openThread()
  fireEvent.click(screen.getByText('답글 수정'))
  const input = screen.getByLabelText<HTMLInputElement>('답글 수정')
  fireEvent.change(input, { target: { value: '고친 내용' } })
  fireEvent.click(screen.getByText('저장'))
  expect(input.readOnly).toBe(true)
  expect(screen.getByText<HTMLButtonElement>('취소').disabled).toBe(true)
  await screen.findByRole('alert')
  expect(input.readOnly).toBe(false)
  expect(input.value).toBe('고친 내용')
})
