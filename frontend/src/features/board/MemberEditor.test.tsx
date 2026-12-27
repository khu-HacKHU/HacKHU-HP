import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { AuthContext } from '../../lib/authContext'
import { MemberBoard } from './MemberBoard'

const archive = '/api/v1/archive-posts'
const start = Date.UTC(2026, 11, 1)
const pdf = (name: string, data = 'a') => new File([data], name + '.pdf')
const failure = () => Response.json({ message: '저장 실패' }, { status: 500 })

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

function board(id: number) {
  const user = {
    id,
    role: 'MEMBER' as const,
    name: '',
    email: '',
    mustChangePassword: false,
  }
  return (
    <AuthContext.Provider
      value={{ session: { user, accessToken: '' }, restoring: false }}
    >
      <MemberBoard
        section="ARCHIVE"
        view={({ items, actions }) =>
          items.map((item) => (
            <button key={item.id} onClick={() => actions.edit(item)}>
              {item.title}
            </button>
          ))
        }
      />
    </AuthContext.Provider>
  )
}

async function openEditor(edit = false, skew = 0) {
  vi.setSystemTime(start + skew)
  HTMLDialogElement.prototype.showModal ??= function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close ??= function () {
    this.open = false
  }
  const issued: string[][] = []
  let nextId = 0
  const issue = vi.fn((names: string[]) => {
    const serverNow = Date.now() - skew
    const uploads = names.map(() => ({
      uploadId: 'u' + ++nextId,
      uploadUrl: 'https://example.com/' + nextId,
      expiresAt: new Date(serverNow + 600_000).toISOString(),
    }))
    return Response.json(
      { uploads },
      { headers: { Date: new Date(serverNow).toUTCString() } },
    )
  })
  const put = vi.fn(async (_file: File) => new Response())
  const save = vi.fn(async (_url: string, _method: string, _body: unknown) =>
    Response.json({ id: 1 }),
  )
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (url.startsWith('/api/v1/member-boards/')) {
      const content = [1, 2].map((id) => ({
        id,
        title: '자료 ' + id,
        content: '본문 ' + id,
      }))
      return Response.json({ content, totalPages: 1 })
    }
    if (init.method === 'GET') {
      const attachments = [9, 3].map((id) => ({ id, fileName: id + '.pdf' }))
      return Response.json({ attachments })
    }
    if (url.startsWith('https://example.com/')) {
      if (init.method !== 'PUT') throw new Error('전송 방식 오류')
      return put(init.body as File)
    }
    const body = JSON.parse(init.body as string)
    if (url === archive + '/upload-urls') {
      const names = body.files.map((f: { fileName: string }) => f.fileName)
      issued.push(names)
      return issue(names)
    }
    return save(url, init.method!, body)
  })
  const view = render(board(1))
  fireEvent.click(await screen.findByText(edit ? '자료 1' : '자료 올리기'))
  if (edit) await screen.findByText('9.pdf ×')
  else {
    fireEvent.change(screen.getByLabelText('제목'), {
      target: { value: '자료 1' },
    })
    fireEvent.change(screen.getByLabelText('내용'), {
      target: { value: '본문 1' },
    })
  }
  return { issued, issue, put, save, ...view }
}

function select(...files: File[]) {
  fireEvent.change(screen.getByLabelText(/첨부파일/), { target: { files } })
}
function submit() {
  fireEvent.click(screen.getByText(/^(게시하기|수정하기)$/))
}
async function finish() {
  submit()
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
}

test.each([
  [false, 600_000],
  [true, 600_000],
  [false, -600_000],
  [true, -600_000],
] as const)(
  '수정 %s, 기기 시차 %i ms에도 만료 전에는 재사용하고 만료 시 새로 올린다',
  async (edit, skew) => {
    const { issued, put, save } = await openEditor(edit, skew)
    save.mockResolvedValueOnce(failure()).mockResolvedValueOnce(failure())
    select(pdf('가'))
    submit()
    expect((await screen.findByRole('alert')).textContent).toBe('저장 실패')
    expect(put).toHaveBeenCalledOnce()
    vi.setSystemTime(start + skew + 599_999)
    submit()
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2))
    expect(issued).toHaveLength(1)
    expect(put).toHaveBeenCalledOnce()
    vi.setSystemTime(start + skew + 600_000)
    await finish()
    expect(put).toHaveBeenCalledTimes(2)
    expect(save.mock.calls.map((call) => call[2])).toMatchObject([
      { uploadIds: ['u1'] },
      { uploadIds: ['u1'] },
      { uploadIds: ['u2'] },
    ])
  },
)

test.each([false, true])(
  '저장만 실패하면 첨부를 한 번만 전송한다 (수정 %s)',
  async (edit) => {
    const { issued, put, save } = await openEditor(edit)
    save.mockResolvedValueOnce(failure())
    const first = pdf('가')
    const second = pdf('가', 'b')
    select(first, second)
    submit()
    await screen.findByText('저장 실패')
    expect(issued).toHaveLength(1)
    expect(put).toHaveBeenCalledTimes(2)
    fireEvent.change(screen.getByLabelText('제목'), {
      target: { value: '새 제목' },
    })
    await finish()
    expect.soft(issued).toEqual([['가.pdf', '가.pdf']])
    expect.soft(put).toHaveBeenCalledTimes(2)
    expect(put.mock.calls[0][0]).toBe(first)
    expect(put.mock.calls[1][0]).toBe(second)
    const body = {
      content: '본문 1',
      uploadIds: ['u1', 'u2'],
      ...(edit ? { attachmentIds: [9, 3] } : {}),
    }
    const url = edit ? archive + '/1' : archive
    const method = edit ? 'PUT' : 'POST'
    expect(save.mock.calls).toEqual([
      [url, method, { ...body, title: '자료 1' }],
      [url, method, { ...body, title: '새 제목' }],
    ])
  },
)

test('전송에 실패한 파일부터 다시 올리고 삭제한 파일과 이름이 같아도 구별한다', async () => {
  const { issued, put, save } = await openEditor()
  put
    .mockResolvedValueOnce(new Response())
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
  save.mockResolvedValueOnce(failure())
  const first = pdf('가')
  const second = pdf('나')
  const replacement = pdf('가', 'b')
  select(first, second)
  submit()
  await screen.findByText(/첨부를 올리지 못했습니다/)
  expect(save).not.toHaveBeenCalled()
  submit()
  await screen.findByText('저장 실패')
  expect(save.mock.calls[0][2]).toMatchObject({ uploadIds: ['u1', 'u3'] })
  fireEvent.click(screen.getByText('가.pdf ×'))
  select(replacement)
  await finish()
  expect(issued).toEqual([['가.pdf', '나.pdf'], ['나.pdf'], ['가.pdf']])
  expect(put.mock.calls[3][0]).toBe(replacement)
  expect(save.mock.calls[1][2]).toMatchObject({ uploadIds: ['u3', 'u4'] })
})

test('발급 기한에 도달한 첨부만 교체하고 만료 전 첨부의 순서를 유지한다', async () => {
  const { issued, save } = await openEditor()
  save.mockResolvedValueOnce(failure()).mockResolvedValueOnce(failure())
  select(pdf('가'))
  submit()
  await screen.findByText('저장 실패')
  vi.setSystemTime(start + 599_999)
  select(pdf('나'))
  submit()
  await screen.findByText('저장 실패')
  vi.setSystemTime(start + 600_000)
  await finish()
  expect(issued).toEqual([['가.pdf'], ['나.pdf'], ['가.pdf']])
  expect(save.mock.calls[2][2]).toMatchObject({ uploadIds: ['u3', 'u2'] })
})

test('서버가 첨부 확정을 거부하면 해당 요청의 모든 파일을 다시 전송한다', async () => {
  const { save } = await openEditor()
  save.mockResolvedValueOnce(
    Response.json(
      { code: 'POST_INVALID_UPLOAD', message: '첨부 오류' },
      { status: 400 },
    ),
  )
  select(pdf('가'), pdf('나'))
  submit()
  await screen.findByText('첨부 오류')
  await finish()
  expect(save.mock.calls[1][2]).toMatchObject({ uploadIds: ['u3', 'u4'] })
})

test('편집기를 닫으면 새 글 초안은 남지만 이전 업로드는 재사용하지 않는다', async () => {
  const { save } = await openEditor()
  save.mockResolvedValueOnce(failure())
  select(pdf('가'))
  submit()
  await screen.findByText('저장 실패')
  fireEvent.click(screen.getByLabelText('닫기'))
  fireEvent.click(screen.getByRole('button', { name: '자료 올리기' }))
  await finish()
  expect(save.mock.calls[1][2]).toEqual({
    title: '자료 1',
    content: '본문 1',
    uploadIds: ['u2'],
  })
})

test.each(['글', '사용자'])(
  '%s 전환 뒤 끝난 PUT으로 이전 글을 저장하지 않는다',
  async (change) => {
    const { put, save, rerender } = await openEditor(true)
    let finishPut!: (response: Response) => void
    put.mockReturnValueOnce(
      new Promise((resolve) => {
        finishPut = resolve
      }),
    )
    select(pdf('가'))
    submit()
    await waitFor(() => expect(put).toHaveBeenCalledOnce())
    if (change === '사용자') rerender(board(2))
    fireEvent.click(await screen.findByText('자료 2'))
    await act(async () => finishPut(new Response()))
    expect(save).not.toHaveBeenCalled()
    await screen.findByText('9.pdf ×')
    await finish()
    expect(save.mock.calls).toEqual([
      [
        archive + '/2',
        'PUT',
        {
          title: '자료 2',
          content: '본문 2',
          attachmentIds: [9, 3],
          uploadIds: [],
        },
      ],
    ])
  },
)

test('전송 중 첫 파일이 만료되면 글 저장을 멈추고 유효한 둘째 파일은 남긴다', async () => {
  const { issued, put, save } = await openEditor()
  save.mockResolvedValueOnce(failure())
  select(pdf('가'))
  submit()
  await screen.findByText('저장 실패')
  vi.setSystemTime(start + 599_999)
  select(pdf('나'))
  put.mockImplementationOnce(async () => {
    vi.setSystemTime(start + 600_000)
    return new Response()
  })
  submit()
  await screen.findByText(/유효 시간이 지났습니다/)
  expect(save).toHaveBeenCalledOnce()
  await finish()
  expect(issued).toEqual([['가.pdf'], ['나.pdf'], ['가.pdf']])
  expect(save.mock.calls[1][2]).toMatchObject({ uploadIds: ['u3', 'u2'] })
})

function slot(expiresAt: string, date?: string) {
  const uploads = [
    { uploadUrl: 'https://example.com/old', uploadId: 'old', expiresAt },
  ]
  return Response.json({ uploads }, { headers: date ? { Date: date } : {} })
}

test.each([undefined, 'invalid'])(
  '서버 Date가 %s이면 발급 요청부터 10분까지만 재사용한다',
  async (date) => {
    const { issue, put, save } = await openEditor(false, 600_000)
    issue.mockReturnValueOnce(
      slot(new Date(start + 600_000).toISOString(), date),
    )
    save.mockResolvedValueOnce(failure()).mockResolvedValueOnce(failure())
    select(pdf('가'))
    submit()
    await screen.findByText('저장 실패')
    submit()
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2))
    expect(put).toHaveBeenCalledOnce()
    vi.setSystemTime(start + 1_200_000)
    await finish()
    expect(put).toHaveBeenCalledTimes(2)
    expect(save.mock.calls[2][2]).toMatchObject({ uploadIds: ['u1'] })
  },
)

test('기기 시계가 뒤로 이동해도 서버가 알려 준 남은 시간만 재사용한다', async () => {
  const clock = vi.spyOn(performance, 'now').mockReturnValue(0)
  const { issue, save } = await openEditor()
  issue.mockReturnValueOnce(
    slot(new Date(start + 3000).toISOString(), new Date(start).toUTCString()),
  )
  save.mockResolvedValueOnce(failure())
  select(pdf('가'))
  submit()
  await screen.findByText('저장 실패')
  vi.setSystemTime(start - 60_000)
  clock.mockReturnValue(3000)
  await finish()
  expect(save.mock.calls[1][2]).toMatchObject({ uploadIds: ['u1'] })
})

test('발급 응답이 늦어 만료되면 전송하지 않고 다시 발급한다', async () => {
  const { issue, put, save } = await openEditor()
  issue.mockImplementationOnce(() => {
    vi.setSystemTime(start + 600_000)
    return slot(
      new Date(start + 600_000).toISOString(),
      new Date(start).toUTCString(),
    )
  })
  select(pdf('가'))
  submit()
  await screen.findByText(/유효 시간이 지났습니다/)
  expect(put).not.toHaveBeenCalled()
  expect(save).not.toHaveBeenCalled()
  await finish()
  expect(save.mock.calls[0][2]).toMatchObject({ uploadIds: ['u1'] })
})

test('만료 시각을 읽을 수 없으면 파일을 전송하지 않고 다음 저장 때 재발급한다', async () => {
  const { issue, put, save } = await openEditor()
  issue.mockReturnValueOnce(slot('invalid'))
  select(pdf('가'))
  submit()
  await screen.findByRole('alert')
  expect(put).not.toHaveBeenCalled()
  expect(save).not.toHaveBeenCalled()
  await finish()
  expect(save.mock.calls[0][2]).toMatchObject({ uploadIds: ['u1'] })
})
