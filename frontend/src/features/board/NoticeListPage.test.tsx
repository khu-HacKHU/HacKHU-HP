import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, expect, test, vi } from 'vitest'
import type { AuthUser } from '../../lib/session'
import { NoticeListPage } from './NoticeListPage'
import { WithAuth } from './testAuth'
import { makeUser } from './testUser'
import type { NoticePage } from './types'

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

function renderList(
  initialPath = '/notice',
  { user = null as AuthUser | null, restoring = false } = {},
) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <WithAuth user={user} restoring={restoring}>
        <NoticeListPage />
      </WithAuth>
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
})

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

/* ---- 글쓰기 버튼 (#33) ---- */

test('방문자에게는 공지 쓰기 버튼이 없다', async () => {
  stubFetch(page())
  renderList()

  await screen.findByText('11월 정기 세미나 안내')
  expect(screen.queryByRole('link', { name: '공지 쓰기' })).toBeNull()
})

test('운영진이 아닌 동아리원에게는 공지 쓰기 버튼이 없다', async () => {
  stubFetch(page())
  renderList('/notice', { user: makeUser('MEMBER') })

  await screen.findByText('11월 정기 세미나 안내')
  expect(screen.queryByRole('link', { name: '공지 쓰기' })).toBeNull()
})

test('운영진에게는 공지 쓰기 버튼이 보인다', () => {
  stubFetch(page())
  renderList('/notice', { user: makeUser('STAFF') })

  const write = screen.getByRole('link', { name: '공지 쓰기' })
  expect(write.getAttribute('href')).toBe('/notice/new')
})

test('관리자에게도 공지 쓰기 버튼이 보인다', () => {
  stubFetch(page())
  renderList('/notice', { user: makeUser('ADMIN') })

  expect(screen.getByRole('link', { name: '공지 쓰기' })).toBeDefined()
})

test('복구가 끝나기 전에는 공지 쓰기 버튼을 두지 않는다', () => {
  // 버튼이 나타났다 사라지면 눌렀던 사람이 왜 사라졌는지 알 수 없다.
  stubFetch(page())
  renderList('/notice', { user: makeUser('STAFF'), restoring: true })

  expect(screen.queryByRole('link', { name: '공지 쓰기' })).toBeNull()
})
