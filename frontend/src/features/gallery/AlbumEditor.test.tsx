import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { AlbumEditor } from './AlbumEditor'

vi.mock('../../components/Modal', () => ({
  Modal: ({ children }: { children: React.ReactNode }) => children,
}))
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

test('앨범 생성만 실패하면 올린 사진을 재전송하지 않고 동일한 순서로 다시 시도한다', async () => {
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL() {
        return 'blob:preview'
      }
      static revokeObjectURL() {}
    },
  )
  const slots = ['a', 'b'].map((uploadId) => ({
    uploadId,
    uploadUrl: 'https://example.com/' + uploadId,
  }))
  const send = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ uploads: slots }))
    .mockResolvedValueOnce(new Response())
    .mockResolvedValueOnce(new Response())
    .mockResolvedValueOnce(Response.json({ code: 'UNKNOWN' }, { status: 500 }))
    .mockResolvedValueOnce(Response.json({ id: 1 }))
  vi.stubGlobal('fetch', send)
  const done = vi.fn()
  render(<AlbumEditor close={vi.fn()} done={done} />)
  fireEvent.change(screen.getByLabelText('앨범 제목'), {
    target: { value: '모임' },
  })
  fireEvent.change(screen.getByLabelText('사진 선택'), {
    target: {
      files: ['a', 'b'].map(
        (name) => new File(['photo'], name + '.jpg', { type: 'image/jpeg' }),
      ),
    },
  })
  fireEvent.click(screen.getByText('앨범 만들기'))
  fireEvent.click(await screen.findByText('앨범 만들기 다시 시도'))
  await waitFor(() => expect(done).toHaveBeenCalledOnce())
  expect(send).toHaveBeenCalledTimes(5)
  for (const [i, slot] of slots.entries())
    expect(send).toHaveBeenNthCalledWith(
      i + 2,
      slot.uploadUrl,
      expect.objectContaining({ method: 'PUT', credentials: 'omit' }),
    )
  expect(JSON.parse(send.mock.calls[4][1].body).uploadIds).toEqual(['a', 'b'])
})
