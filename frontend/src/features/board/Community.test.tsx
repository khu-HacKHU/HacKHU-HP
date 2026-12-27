import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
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
async function openThread(second = false) {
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
    <Community
      actions={actions}
      items={
        second
          ? [item, { ...item, id: 2, title: '다른 글', replies: 0 }]
          : [item]
      }
      focused
      jump={vi.fn()}
    >
      {null}
    </Community>,
  )
  if (second) {
    await waitFor(() =>
      expect(screen.getAllByText(row.content)).toHaveLength(2),
    )
    return screen.getAllByLabelText<HTMLInputElement>('답글')[0]
  }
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

test.each(['등록', '수정'])(
  '늦은 목록 응답이 답글 %s 실패 안내를 지우지 않는다',
  async (action) => {
    const draft = await openThread()
    let finish!: (rows: (typeof row)[]) => void
    const pending = new Promise<(typeof row)[]>((resolve) => {
      finish = resolve
    })
    vi.mocked(fetchReplies).mockReturnValueOnce(pending)
    vi.mocked(reply).mockResolvedValueOnce(row)
    fireEvent.change(draft, { target: { value: '첫 답글' } })
    fireEvent.click(screen.getByText('등록 ↑'))
    await waitFor(() => expect(draft.value).toBe(''))

    const editing = action === '수정'
    const request = editing ? changeReply : reply
    vi.mocked(request).mockRejectedValueOnce(new Error('요청 실패'))
    if (editing) fireEvent.click(screen.getByText('답글 수정'))
    const input = editing
      ? screen.getByLabelText<HTMLInputElement>('답글 수정')
      : draft
    const submit = screen.getByText(editing ? '저장' : '등록 ↑')
    fireEvent.change(input, { target: { value: '두 번째 내용' } })
    fireEvent.click(submit)
    await screen.findByRole('alert')
    finish([row, { ...row, id: 3, content: '첫 답글' }])
    await screen.findByText('첫 답글')
    expect(screen.getByRole('alert').textContent).toContain('요청 실패')
    expect(input.value).toBe('두 번째 내용')

    if (editing) vi.mocked(changeReply).mockResolvedValueOnce(undefined)
    else vi.mocked(reply).mockResolvedValueOnce(row)
    fireEvent.click(submit)
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  },
)

test('목록 재시도에 성공하면 조회 오류만 사라진다', async () => {
  const input = await openThread()
  vi.mocked(fetchReplies).mockRejectedValueOnce(new Error('조회 실패'))
  vi.mocked(reply)
    .mockResolvedValueOnce(row)
    .mockRejectedValueOnce(new Error('등록 실패'))
  const submit = screen.getByText('등록 ↑')
  fireEvent.change(input, { target: { value: '첫 답글' } })
  fireEvent.click(submit)
  await screen.findByText('다시 시도')
  fireEvent.change(input, { target: { value: '두 번째 답글' } })
  fireEvent.click(submit)
  await screen.findByText('등록 실패')
  fireEvent.click(screen.getByText('다시 시도'))
  await waitFor(() => expect(screen.queryByText('다시 시도')).toBeNull())
  expect(screen.getByRole('alert').textContent).toBe('등록 실패')
})

test.each(['취소', '저장', '저장 실패 후 취소'])(
  '다른 답글을 수정하다 %s해도 등록 실패 안내와 초안이 남는다',
  async (action) => {
    const draft = await openThread()
    vi.mocked(reply).mockRejectedValueOnce(new Error('등록 실패'))
    fireEvent.change(draft, { target: { value: '미등록 답글' } })
    fireEvent.click(screen.getByText('등록 ↑'))
    await screen.findByText('등록 실패')

    fireEvent.click(screen.getByText('답글 수정'))
    fireEvent.change(screen.getByLabelText('답글 수정'), {
      target: { value: '수정 내용' },
    })
    if (action === '저장 실패 후 취소') {
      vi.mocked(changeReply).mockRejectedValueOnce(new Error('수정 실패'))
      fireEvent.click(screen.getByText('저장'))
      await screen.findByText('수정 실패')
      expect(screen.getByText('등록 실패')).toBeTruthy()
    }
    if (action === '저장')
      vi.mocked(changeReply).mockResolvedValueOnce(undefined)
    fireEvent.click(screen.getByText(action === '저장' ? '저장' : '취소'))
    await screen.findByText('답글 수정')
    expect(screen.getByRole('alert').textContent).toBe('등록 실패')
    expect(draft.value).toBe('미등록 답글')
  },
)

test.each([false, true])(
  '등록 중 같은 문구를 다시 입력하면 보존한다 (접었다 펴기 %s)',
  async (fold) => {
    const input = await openThread()
    vi.mocked(reply).mockResolvedValueOnce(row)
    fireEvent.change(input, { target: { value: '동일 문구' } })
    fireEvent.click(screen.getByText('등록 ↑'))
    fireEvent.change(input, { target: { value: '' } })
    fireEvent.change(input, { target: { value: '동일 문구' } })
    await waitFor(() =>
      expect(screen.getByText<HTMLButtonElement>('답글 수정').disabled).toBe(
        false,
      ),
    )
    if (fold) {
      fireEvent.click(screen.getByText('답글 1'))
      fireEvent.click(screen.getByText('답글 1'))
    }
    expect(screen.getByLabelText<HTMLInputElement>('답글').value).toBe(
      '동일 문구',
    )
  },
)

test('접었다 펴도 글마다 작성하던 답글이 남는다', async () => {
  const first = await openThread(true)
  fireEvent.change(first, { target: { value: '첫 초안' } })
  fireEvent.click(screen.getByText('답글 1'))
  const second = screen.getByLabelText<HTMLInputElement>('답글')
  expect(second.value).toBe('')
  fireEvent.change(second, { target: { value: '다른 초안' } })
  fireEvent.click(screen.getByText('답글 1'))
  expect(
    screen.getAllByLabelText<HTMLInputElement>('답글').map((el) => el.value),
  ).toEqual(['첫 초안', '다른 초안'])
})

async function startPendingReply(second = false) {
  const input = await openThread(second)
  let finish!: (value: typeof row) => void
  let fail!: (error: Error) => void
  vi.mocked(reply)
    .mockClear()
    .mockReturnValueOnce(
      new Promise((resolve, reject) => {
        finish = resolve
        fail = reject
      }),
    )
  fireEvent.change(input, { target: { value: '전송할 답글' } })
  fireEvent.click(screen.getAllByText('등록 ↑')[0])
  const toggle = () => fireEvent.click(screen.getByText('답글 1'))
  toggle()
  return { toggle, finish, fail }
}

test('답글 등록 중 접었다 펴도 해당 글에서만 중복 전송을 막는다', async () => {
  const { toggle, finish } = await startPendingReply(true)
  const other = screen.getByLabelText<HTMLInputElement>('답글')
  fireEvent.change(other, { target: { value: '다른 글 초안' } })
  expect(screen.getByText<HTMLButtonElement>('등록 ↑').disabled).toBe(false)
  toggle()
  const submit = screen.getAllByText<HTMLButtonElement>('등록 ↑')[0]
  fireEvent.click(submit)
  expect(reply).toHaveBeenCalledTimes(1)
  expect(submit.disabled).toBe(true)
  const input = screen.getAllByLabelText<HTMLInputElement>('답글')[0]
  fireEvent.change(input, { target: { value: '' } })
  fireEvent.change(input, { target: { value: '전송할 답글' } })
  await act(async () => finish(row))
  expect(submit.disabled).toBe(false)
  expect(input.value).toBe('전송할 답글')
  expect(other.value).toBe('다른 글 초안')
})

test('접힌 동안 등록에 성공하면 보낸 초안을 비운다', async () => {
  const { toggle, finish } = await startPendingReply()
  await act(async () => finish(row))
  toggle()
  await screen.findByText(row.content)
  expect(screen.getByLabelText<HTMLInputElement>('답글').value).toBe('')
  expect(screen.queryByRole('alert')).toBeNull()
})

test('접힌 동안 등록 실패 시 초안과 안내가 남고 재시도할 수 있다', async () => {
  const { toggle, fail } = await startPendingReply()
  await act(async () => fail(new Error('등록 실패')))
  toggle()
  await screen.findByText(row.content)
  expect(screen.getByRole('alert').textContent).toBe('등록 실패')
  toggle()
  toggle()
  const input = screen.getByLabelText<HTMLInputElement>('답글')
  expect(input.value).toBe('전송할 답글')
  expect(screen.getByRole('alert').textContent).toBe('등록 실패')
  vi.mocked(reply).mockResolvedValueOnce(row)
  fireEvent.click(screen.getByText('등록 ↑'))
  await waitFor(() => expect(input.value).toBe(''))
  expect(reply).toHaveBeenCalledTimes(2)
  expect(screen.queryByRole('alert')).toBeNull()
})

async function startSavingEdit() {
  const draft = await openThread()
  fireEvent.change(draft, { target: { value: '미등록 초안' } })
  let finish!: () => void
  let fail!: (error: Error) => void
  vi.mocked(changeReply)
    .mockClear()
    .mockReturnValueOnce(
      new Promise<void>((resolve, reject) => {
        finish = resolve
        fail = reject
      }),
    )
  fireEvent.click(screen.getByText('답글 수정'))
  fireEvent.change(screen.getByLabelText('답글 수정'), {
    target: { value: '수정한 답글' },
  })
  fireEvent.click(screen.getByText('저장'))
  expect(changeReply).toHaveBeenCalledTimes(1)
  expect(screen.getByText<HTMLButtonElement>('저장').disabled).toBe(true)
  const toggle = () => fireEvent.click(screen.getByText('답글 1'))
  toggle()
  return { toggle, finish, fail }
}

test('수정 저장 중 접었다 펴도 같은 답글을 다시 저장하거나 삭제할 수 없다', async () => {
  const { toggle, finish } = await startSavingEdit()
  toggle()
  await screen.findByText(/^(저장|답글 수정)$/)
  const edit = screen.queryByText('답글 수정')
  if (edit) fireEvent.click(edit)
  fireEvent.click(screen.getByText('저장'))
  expect(changeReply).toHaveBeenCalledTimes(1)
  expect(screen.queryByText('답글 삭제')).toBeNull()
  expect(screen.getByText<HTMLButtonElement>('등록 ↑').disabled).toBe(true)
  expect(screen.getByText<HTMLButtonElement>('취소').disabled).toBe(true)
  vi.mocked(fetchReplies).mockResolvedValue([
    { ...row, content: '서버의 최신 답글' },
  ])
  await act(async () => finish())
  await screen.findByText('서버의 최신 답글')
  expect(screen.getByLabelText<HTMLInputElement>('답글').value).toBe(
    '미등록 초안',
  )
  expect(screen.getByText<HTMLButtonElement>('답글 삭제').disabled).toBe(false)
})

test('접힌 동안 수정에 실패하면 편집 내용과 안내를 복원하고 재시도한다', async () => {
  const { toggle, fail } = await startSavingEdit()
  await act(async () => fail(new Error('수정 실패')))
  toggle()
  expect((await screen.findByRole('alert')).textContent).toBe('수정 실패')
  const input = screen.getByLabelText<HTMLInputElement>('답글 수정')
  expect(input.value).toBe('수정한 답글')
  expect(input.readOnly).toBe(false)
  vi.mocked(changeReply).mockResolvedValueOnce(undefined)
  vi.mocked(fetchReplies).mockResolvedValue([
    { ...row, content: '수정한 답글' },
  ])
  fireEvent.click(screen.getByText('저장'))
  await screen.findByText('수정한 답글')
  expect(changeReply).toHaveBeenCalledTimes(2)
  expect(changeReply).toHaveBeenLastCalledWith(1, 2, '수정한 답글')
  expect(screen.queryByRole('alert')).toBeNull()
})

test('접힌 동안 수정에 성공하면 펼칠 때 최신 답글을 조회한다', async () => {
  const { toggle, finish } = await startSavingEdit()
  await act(async () => finish())
  vi.mocked(fetchReplies).mockResolvedValue([
    { ...row, content: '새 답글 내용' },
  ])
  toggle()
  expect(screen.queryByText(row.content)).toBeNull()
  await screen.findByText('새 답글 내용')
  expect(screen.queryByLabelText('답글 수정')).toBeNull()
})

test('삭제 확인과 처리 중에는 같은 글의 수정과 등록을 막는다', async () => {
  HTMLDialogElement.prototype.showModal ??= function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close ??= function () {
    this.open = false
  }
  const draft = await openThread()
  fireEvent.change(draft, { target: { value: '다음 답글' } })
  let finish!: () => void
  vi.mocked(changeReply)
    .mockClear()
    .mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finish = resolve
      }),
    )
  fireEvent.click(screen.getByText('답글 삭제'))
  const confirm = within(
    screen.getByRole('dialog'),
  ).getByText<HTMLButtonElement>('삭제')
  fireEvent.click(confirm)
  expect(confirm.disabled).toBe(true)
  expect(screen.getByText<HTMLButtonElement>('답글 수정').disabled).toBe(true)
  expect(screen.getByText<HTMLButtonElement>('등록 ↑').disabled).toBe(true)
  expect(changeReply).toHaveBeenCalledTimes(1)
  vi.mocked(fetchReplies).mockResolvedValue([])
  await act(async () => finish())
  expect(screen.queryByText('답글 수정')).toBeNull()
  expect(screen.getByText<HTMLButtonElement>('등록 ↑').disabled).toBe(false)
})

const otherReply = { ...row, id: 3, content: '다른 답글' }
test.each(['저장 실패 먼저', '목록 응답 먼저'])(
  '수정 대상이 목록에서 빠져도 취소하고 다른 작업을 계속한다 (%s)',
  async (order) => {
    const { toggle, fail } = await startSavingEdit()
    const reject = () => act(async () => fail(new Error('수정 실패')))
    if (order === '저장 실패 먼저') await reject()
    vi.mocked(fetchReplies).mockResolvedValue([otherReply])
    toggle()
    await screen.findByText(otherReply.content)
    if (order === '목록 응답 먼저') {
      expect(screen.getByText<HTMLButtonElement>('취소').disabled).toBe(true)
      await reject()
    }
    expect(screen.getByText<HTMLButtonElement>('취소').disabled).toBe(false)
    expect(screen.getByText(/현재 목록/)).toBeTruthy()
    expect(screen.getByText('수정 실패')).toBeTruthy()
    expect(screen.getByDisplayValue('수정한 답글')).toBeTruthy()
    fireEvent.click(screen.getByText('취소'))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByText<HTMLButtonElement>('답글 수정').disabled).toBe(
      false,
    )
    expect(screen.getByText<HTMLButtonElement>('답글 삭제').disabled).toBe(
      false,
    )
    expect(screen.getByLabelText<HTMLInputElement>('답글').value).toBe(
      '미등록 초안',
    )
    vi.mocked(reply).mockResolvedValueOnce(row)
    fireEvent.click(screen.getByText('등록 ↑'))
    await waitFor(() =>
      expect(screen.getByLabelText<HTMLInputElement>('답글').value).toBe(''),
    )
    expect(reply).toHaveBeenLastCalledWith(1, '미등록 초안')
    expect(changeReply).toHaveBeenCalledTimes(1)
  },
)

test('저장 전 목록에서 빠진 답글은 다시 조회되면 편집 초안으로 돌아온다', async () => {
  await openThread()
  fireEvent.click(screen.getByText('답글 수정'))
  fireEvent.change(screen.getByLabelText('답글 수정'), {
    target: { value: '작성 중' },
  })
  const reopen = () => {
    fireEvent.click(screen.getByText('답글 1'))
    fireEvent.click(screen.getByText('답글 1'))
  }
  vi.mocked(fetchReplies).mockRejectedValueOnce(new Error('조회 실패'))
  reopen()
  await screen.findByText('조회 실패')
  expect(screen.queryByText(/현재 목록/)).toBeNull()
  expect(screen.getByDisplayValue('작성 중')).toBeTruthy()
  vi.mocked(fetchReplies).mockResolvedValueOnce([otherReply])
  fireEvent.click(screen.getByText('다시 시도'))
  await screen.findByText(otherReply.content)
  expect(screen.getByText<HTMLButtonElement>('취소').disabled).toBe(false)
  expect(screen.getByText(/현재 목록/)).toBeTruthy()
  expect(screen.queryByText('저장')).toBeNull()
  reopen()
  await screen.findByText('저장')
  expect(screen.queryByText(/현재 목록/)).toBeNull()
  expect(screen.getByLabelText<HTMLInputElement>('답글 수정').value).toBe(
    '작성 중',
  )
})
