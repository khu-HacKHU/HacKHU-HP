import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { NoticeEditor } from './NoticeEditor'
vi.mock('../../components/Modal', () => ({
  Modal: ({ children }: { children: React.ReactNode }) => children,
}))
afterEach(() => vi.unstubAllGlobals())
const item = {
  id: 7,
  title: '세미나',
  content: '일정',
  author: { id: 1, name: '운영진' },
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
}
function show(edit = false) {
  const done = vi.fn()
  render(
    <NoticeEditor
      draft={{ title: '', content: '' }}
      item={edit ? item : undefined}
      close={vi.fn()}
      done={done}
    />,
  )
  return done
}
test.each([false, true])(
  '제목 공백을 제거하고 본문 줄바꿈을 유지한다 (수정 %s)',
  async (edit) => {
    const send = vi.fn().mockResolvedValue(Response.json(item))
    vi.stubGlobal('fetch', send)
    const done = show(edit)
    const title = screen.getByLabelText('제목')
    const content = screen.getByLabelText('본문')
    expect((title as HTMLInputElement).value).toBe(edit ? item.title : '')
    const button = screen.getByRole('button', {
      name: edit ? '수정하기' : '게시하기',
    })
    expect((button as HTMLButtonElement).disabled).toBe(!edit)
    fireEvent.change(title, { target: { value: '  발표  ' } })
    fireEvent.change(content, { target: { value: '일시\n장소' } })
    fireEvent.click(button)
    await waitFor(() => expect(done).toHaveBeenCalledWith(item))
    const [url, init] = send.mock.calls[0]
    expect(url).toBe(edit ? '/api/v1/notices/7' : '/api/v1/notices')
    expect(init.method).toBe(edit ? 'PUT' : 'POST')
    expect(JSON.parse(init.body)).toEqual({
      title: '발표',
      content: '일시\n장소',
    })
  },
)
test('저장에 실패해도 쓴 내용은 유지한다', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValue(Response.json({ code: 'UNKNOWN' }, { status: 500 })),
  )
  const done = show(true)
  fireEvent.click(screen.getByRole('button', { name: '수정하기' }))
  await screen.findByRole('alert')
  expect((screen.getByLabelText('본문') as HTMLTextAreaElement).value).toBe(
    '일정',
  )
  expect(done).not.toHaveBeenCalled()
})
