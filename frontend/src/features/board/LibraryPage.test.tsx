import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { MemberBoard } from './MemberBoard'
import { ApiError } from '../../lib/api'
import { archiveDetail, download, list } from './memberApi'

vi.mock('../../lib/useAuth', () => ({
  useAuth: () => ({ session: { user: { id: 1, role: 'MEMBER' } } }),
}))
vi.mock('./memberApi', async (load) => ({
  ...(await load<typeof import('./memberApi')>()),
  archiveDetail: vi.fn(),
  download: vi.fn(),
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

afterEach(() => {
  vi.unstubAllGlobals()
  vi.mocked(archiveDetail).mockReset()
  vi.mocked(download).mockReset()
})
const file = {
  id: 3,
  fileName: '자료.pdf',
  size: 1024,
  contentType: 'application/pdf',
}
const detail = { id: 1, title: '첫 문서', content: '본문', attachments: [file] }
async function openBook() {
  HTMLDialogElement.prototype.showModal ??= function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close ??= function () {
    this.open = false
  }
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  const createdAt = '2026-11-07T09:30:00Z'
  const item = {
    id: 1,
    title: detail.title,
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
  }
  vi.mocked(list).mockResolvedValueOnce({
    content: [item, { ...item, id: 2, title: '다른 문서' }],
    page: 0,
    totalPages: 1,
    totalElements: 2,
  })
  vi.mocked(archiveDetail).mockResolvedValueOnce(detail)
  render(<MemberBoard view={Library} section="ARCHIVE" />)
  fireEvent.click(await screen.findByText(detail.title))
  return screen.findByText(/자료\.pdf/)
}

test('삭제된 첨부는 상세를 다시 조회해 목록에서 뺀다', async () => {
  const button = await openBook()
  vi.mocked(download).mockRejectedValueOnce(
    new ApiError(404, 'POST_ATTACHMENT_NOT_FOUND', '첨부 없음'),
  )
  vi.mocked(archiveDetail).mockResolvedValueOnce({
    ...detail,
    content: '새 본문',
    attachments: [],
  })
  fireEvent.click(button)
  await screen.findByText('새 본문')
  expect(screen.queryByText(/자료\.pdf/)).toBeNull()
})

test('다운로드 제한 시간을 안내하고 같은 파일을 다시 받는다', async () => {
  const button = await openBook()
  vi.mocked(download)
    .mockRejectedValueOnce(
      new ApiError(429, 'TOO_MANY_REQUESTS', '요청 제한', 17),
    )
    .mockResolvedValueOnce(undefined)
  fireEvent.click(button)
  expect((await screen.findByRole('alert')).textContent).toContain('17초')
  fireEvent.click(button)
  expect(download).toHaveBeenCalledTimes(2)
  expect(download).toHaveBeenLastCalledWith(1, file)
  expect(screen.queryByRole('alert')).toBeNull()
})

test('이전 문서의 늦은 다운로드 실패는 열린 문서를 바꾸지 않는다', async () => {
  const button = await openBook()
  let fail!: (error: Error) => void
  vi.mocked(download).mockReturnValueOnce(
    new Promise((_, reject) => {
      fail = reject
    }),
  )
  fireEvent.click(button)
  fireEvent.click(screen.getByLabelText('닫기'))
  vi.mocked(archiveDetail).mockResolvedValueOnce({
    ...detail,
    id: 2,
    content: '두 번째 본문',
    attachments: [],
  })
  fireEvent.click(screen.getByText('다른 문서'))
  await screen.findByText('두 번째 본문')
  await act(async () =>
    fail(new ApiError(404, 'POST_ATTACHMENT_NOT_FOUND', '첨부 없음')),
  )
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByText('두 번째 본문')).toBeTruthy()
  expect(archiveDetail).toHaveBeenLastCalledWith(2)
})

test('일반 다운로드 오류는 상세 재조회 없이 안내한다', async () => {
  const button = await openBook()
  vi.mocked(download).mockRejectedValueOnce(new Error('다운로드 실패'))
  fireEvent.click(button)
  expect((await screen.findByRole('alert')).textContent).toBe('다운로드 실패')
  expect(archiveDetail).toHaveBeenCalledTimes(1)
  expect(button.isConnected).toBe(true)
})

test('검색어를 되돌려도 새 목록을 받기 전에는 이전 자료를 수정할 수 없다', async () => {
  await openBook()
  fireEvent.click(screen.getByLabelText('닫기'))
  const search = screen.getByRole('searchbox')
  fireEvent.change(search, { target: { value: '문서' } })
  fireEvent.change(search, { target: { value: '' } })
  vi.mocked(archiveDetail).mockResolvedValueOnce({
    ...detail,
    content: '새 본문',
  })
  fireEvent.click(screen.getByText(detail.title))
  expect(screen.getByText<HTMLButtonElement>('수정').disabled).toBe(true)
  await screen.findByText('아직 글이 없습니다.')
  expect(screen.queryByRole('dialog')).toBeNull()
})

test.each(['닫기', '자료 올리기'])(
  '목록에서 열린 자료가 빠지면 유실된 초점만 검색창으로 옮긴다 (기존 초점 %s)',
  async (name) => {
    await openBook()
    fireEvent.click(screen.getByLabelText('닫기'))
    const search = screen.getByRole('searchbox')
    fireEvent.change(search, { target: { value: '다른 검색' } })
    vi.mocked(archiveDetail).mockResolvedValueOnce(detail)
    fireEvent.click(screen.getByText(detail.title))
    const target = screen.getByRole('button', { name })
    target.focus()
    expect(document.activeElement).toBe(target)
    await screen.findByText('검색 결과가 없습니다.')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(name === '닫기' ? search : target)
  },
)
