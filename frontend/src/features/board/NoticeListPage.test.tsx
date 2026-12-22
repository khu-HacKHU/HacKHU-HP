import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, expect, test, vi } from 'vitest'
import { NoticeListPage } from './NoticeListPage'
import type { NoticePage } from './types'

vi.mock('../../components/Modal', () => ({
  Modal: ({ children }: { children: React.ReactNode }) => children,
}))
const auth = vi.hoisted(() => ({ role: null as string | null }))
test('비회원이 공지 작성 주소를 열면 공개 목록으로 이동한다', async () => {
  stubFetch(page())
  render(
    <MemoryRouter initialEntries={['/notice/new']}>
      <Routes>
        <Route path="/notice/new" element={<NoticeListPage creating />} />
        <Route path="/notice" element={<p>목록 도착</p>} />
      </Routes>
    </MemoryRouter>,
  )
  expect(await screen.findByText('목록 도착')).toBeDefined()
})
vi.mock('../../lib/useAuth', () => ({
  useAuth: () => ({
    session: auth.role ? { user: { role: auth.role } } : null,
  }),
}))

function notice(id: number, title: string) {
  return {
    id,
    title,
    author: { id: 7, name: '홍길동' },
    createdAt: '2026-11-07T09:30:00Z',
    updatedAt: '2026-11-07T09:30:00Z',
  }
}

function page(partial: Partial<NoticePage> = {}): NoticePage {
  return {
    content: [notice(42, '11월 정기 세미나 안내')],
    page: 0,
    size: 20,
    totalElements: 1,
    totalPages: 1,
    ...partial,
  }
}

function stubFetch(body: NoticePage | { status: number }) {
  const spy = vi.fn(() => {
    if ('status' in body) {
      return Promise.resolve(
        new Response(JSON.stringify({ code: 'UNKNOWN' }), {
          status: body.status,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
    }
    return Promise.resolve(
      new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
  })
  vi.stubGlobal('fetch', spy)
  return spy
}

function renderList(initialPath = '/notice') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <NoticeListPage />
    </MemoryRouter>,
  )
}

/** 그 이름의 버튼이 눌릴 수 없는 상태인지. */
function disabledOf(name: string): boolean {
  const button = screen.getByRole('button', { name })
  return (button as HTMLButtonElement).disabled
}

beforeEach(() => {
  vi.unstubAllGlobals()
  auth.role = null
})

test.each([null, 'PENDING', 'MEMBER', 'STAFF', 'ADMIN'])(
  '공지 작성은 운영진과 관리자에게만 제목 옆에 표시한다 (%s)',
  async (role) => {
    auth.role = role
    stubFetch(page())
    renderList()
    await screen.findByText('11월 정기 세미나 안내')
    const action = screen.queryByRole('button', { name: '공지 작성' })
    if (role === 'STAFF' || role === 'ADMIN') {
      const heading = screen.getByRole('heading', { name: '공지' })
      expect(action?.parentElement).toBe(heading.parentElement)
    } else expect(action).toBeNull()
  },
)

test('공지 제목과 작성자, 작성일이 보인다', async () => {
  stubFetch(page())
  renderList()

  expect(await screen.findByText('11월 정기 세미나 안내')).toBeDefined()
  expect(screen.getByText('홍길동')).toBeDefined()
  expect(screen.getByText('2026-11-07')).toBeDefined()
})

test('제목을 누르면 상세로 가는 링크다', async () => {
  stubFetch(page())
  renderList()

  const link = await screen.findByRole('link', {
    name: /11월 정기 세미나 안내/,
  })
  expect(link.getAttribute('href')).toBe('/notice/42')
})

test('공지가 없으면 빈 목록 안내가 보인다', async () => {
  stubFetch(page({ content: [], totalElements: 0, totalPages: 0 }))
  renderList()

  expect(await screen.findByText('아직 공지가 없습니다.')).toBeDefined()
})

test('목록 화면은 size를 보내지 않고 page만 보낸다', async () => {
  // 한 페이지 20개는 서버의 기본값이다 (board backend 4-2-3).
  const spy = stubFetch(page())
  renderList()

  await screen.findByText('11월 정기 세미나 안내')
  expect(spy).toHaveBeenCalledWith('/api/v1/notices?page=0', expect.anything())
})

test('주소의 page는 1부터 세고 서버에는 0부터 보낸다', async () => {
  const spy = stubFetch(page({ page: 2, totalPages: 5 }))
  renderList('/notice?page=3')

  await screen.findByText('11월 정기 세미나 안내')
  expect(spy).toHaveBeenCalledWith('/api/v1/notices?page=2', expect.anything())
})

test('page가 이상한 값이면 첫 페이지를 부른다', async () => {
  const spy = stubFetch(page())
  renderList('/notice?page=-2')

  await screen.findByText('11월 정기 세미나 안내')
  expect(spy).toHaveBeenCalledWith('/api/v1/notices?page=0', expect.anything())
})

test('페이지가 하나면 페이지 번호를 두지 않는다', async () => {
  stubFetch(page())
  renderList()

  await screen.findByText('11월 정기 세미나 안내')
  expect(screen.queryByRole('navigation')).toBeNull()
})

test('페이지 번호를 누르면 그 페이지를 부른다', async () => {
  const spy = stubFetch(page({ totalPages: 3 }))
  renderList()

  await screen.findByText('11월 정기 세미나 안내')
  fireEvent.click(screen.getByRole('button', { name: '2' }))

  await waitFor(() => {
    expect(spy).toHaveBeenCalledWith(
      '/api/v1/notices?page=1',
      expect.anything(),
    )
  })
})

test('페이지를 넘겨도 검색어를 유지한다', async () => {
  stubFetch(page({ totalPages: 3 }))
  renderList('/notice?q=세미나')

  await screen.findByText('11월 정기 세미나 안내')
  fireEvent.click(screen.getByRole('button', { name: '2' }))

  await waitFor(() => {
    expect(
      screen.getByRole('button', { name: '2' }).getAttribute('aria-current'),
    ).toBe('page')
  })
  expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe(
    '세미나',
  )
})

test('첫 페이지에서는 이전 버튼을 누를 수 없다', async () => {
  stubFetch(page({ totalPages: 3 }))
  renderList()

  await screen.findByText('11월 정기 세미나 안내')
  expect(disabledOf('이전')).toBe(true)
  expect(disabledOf('다음')).toBe(false)
})

test('마지막 페이지에서는 다음 버튼을 누를 수 없다', async () => {
  stubFetch(page({ page: 2, totalPages: 3 }))
  renderList('/notice?page=3')

  await screen.findByText('11월 정기 세미나 안내')
  expect(disabledOf('다음')).toBe(true)
})

test('목록을 못 불러오면 안내와 다시 시도 버튼이 보인다', async () => {
  stubFetch({ status: 500 })
  renderList()

  expect(await screen.findByRole('alert')).toBeDefined()
  expect(screen.getByRole('button', { name: '다시 시도' })).toBeDefined()
})

test('검색은 현재 페이지에서 제목의 대소문자를 구분하지 않고 필터링한다', async () => {
  const fetch = stubFetch(
    page({ content: [notice(17, 'CTF 팀 모집'), notice(18, '세미나')] }),
  )
  renderList()
  await screen.findByText('세미나')
  const search = screen.getByRole('searchbox')
  fireEvent.change(search, { target: { value: 'ctf' } })
  expect(screen.getByText('CTF 팀 모집')).toBeDefined()
  expect(screen.queryByText('세미나')).toBeNull()
  fireEvent.change(search, { target: { value: '없는 제목' } })
  expect(screen.getByText('일치하는 공지가 없습니다.')).toBeDefined()
  fireEvent.change(search, { target: { value: '' } })
  expect(screen.getByText('세미나')).toBeDefined()
  expect(fetch).toHaveBeenCalledTimes(1)
})

test.each(['/notice?q=기존', '/notice/new'])(
  '등록한 공지의 ID로만 펼친다 (%s)',
  async (url) => {
    auth.role = 'STAFF'
    const saved = notice(43, '새 공지')
    let posted = false
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url, init) => {
        if (init?.method === 'POST') {
          posted = true
          return Response.json({ ...saved, content: '내용' })
        }
        return Response.json(
          posted ? page({ content: [notice(44, '다른 공지'), saved] }) : page(),
        )
      }),
    )
    render(
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/notice" element={<NoticeListPage />} />
          <Route path="/notice/new" element={<NoticeListPage creating />} />
          <Route path="/notice/43" element={<p>새 공지 열림</p>} />
        </Routes>
      </MemoryRouter>,
    )
    if (url !== '/notice/new')
      fireEvent.click(screen.getByRole('button', { name: '공지 작성' }))
    fireEvent.change(screen.getByLabelText('제목'), {
      target: { value: saved.title },
    })
    fireEvent.change(screen.getByLabelText('본문'), {
      target: { value: '내용' },
    })
    fireEvent.click(screen.getByRole('button', { name: '게시하기' }))
    expect(await screen.findByText('새 공지 열림')).toBeDefined()
  },
)
