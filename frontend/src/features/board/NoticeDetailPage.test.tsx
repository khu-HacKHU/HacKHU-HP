import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, expect, test, vi } from 'vitest'
import type { AuthUser } from '../../lib/session'
import { NoticeDetailPage } from './NoticeDetailPage'
import { WithAuth } from './testAuth'
import { makeUser } from './testUser'
import type { Notice } from './types'

const detail: Notice = {
  id: 42,
  title: '11월 정기 세미나 안내',
  content: '일시: 11월 14일 19시\n장소: 동아리방',
  author: { id: 7, name: '홍길동' },
  createdAt: '2026-11-07T09:30:00Z',
  updatedAt: '2026-11-07T09:30:00Z',
}

type Fail = { status: number; code?: string }

/** GET은 notice를, DELETE는 onDelete가 돌려주는 것을 쓴다. */
function stubFetch(notice: Notice | Fail, onDelete?: Fail) {
  const spy = vi.fn((_url: string, init?: { method?: string }) => {
    const method = init?.method ?? 'GET'
    if (method === 'DELETE') {
      if (onDelete === undefined) {
        return Promise.resolve(new Response(null, { status: 204 }))
      }
      return Promise.resolve(
        new Response(JSON.stringify({ code: onDelete.code ?? 'UNKNOWN' }), {
          status: onDelete.status,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
    }
    if ('status' in notice) {
      return Promise.resolve(
        new Response(JSON.stringify({ code: notice.code ?? 'UNKNOWN' }), {
          status: notice.status,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
    }
    return Promise.resolve(
      new Response(JSON.stringify(notice), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
  })
  vi.stubGlobal('fetch', spy)
  return spy
}

function renderDetail({
  path = '/notice/42',
  user = null as AuthUser | null,
} = {}) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <WithAuth user={user}>
        <Routes>
          <Route path="/notice/:noticeId" element={<NoticeDetailPage />} />
          <Route path="/notice" element={<p>공지 목록 자리</p>} />
        </Routes>
      </WithAuth>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.unstubAllGlobals()
})

test('제목과 본문, 작성자와 작성일이 보인다', async () => {
  stubFetch(detail)
  renderDetail()

  expect(
    await screen.findByRole('heading', { name: '11월 정기 세미나 안내' }),
  ).toBeDefined()
  expect(screen.getByText('홍길동')).toBeDefined()
  expect(screen.getByText('2026-11-07')).toBeDefined()
})

test('본문의 줄바꿈을 CSS로 살린다', async () => {
  // HTML로 해석하지 않고 글자 그대로 넣는다 (secure-coding.md 4절, CWE-79).
  stubFetch(detail)
  renderDetail()

  // 글자로 찾으면 공백이 하나로 합쳐지므로 줄바꿈은 textContent로 확인한다.
  const content = await screen.findByText('일시: 11월 14일 19시 장소: 동아리방')
  expect(content.textContent).toBe('일시: 11월 14일 19시\n장소: 동아리방')
  expect(content.innerHTML).not.toContain('<br')
})

test('본문에 태그가 들어 있어도 글자로 보인다', async () => {
  stubFetch({ ...detail, content: '<img src=x onerror=alert(1)>' })
  renderDetail()

  const content = await screen.findByText('<img src=x onerror=alert(1)>')
  expect(content.querySelector('img')).toBeNull()
})

test('고친 적이 없으면 수정됨이 보이지 않는다', async () => {
  stubFetch(detail)
  renderDetail()

  await screen.findByText('홍길동')
  expect(screen.queryByText('수정됨')).toBeNull()
})

test('고친 글에는 수정됨이 보인다', async () => {
  stubFetch({ ...detail, updatedAt: '2026-11-07T10:05:00Z' })
  renderDetail()

  expect(await screen.findByText('수정됨')).toBeDefined()
})

test('없는 공지면 안내와 목록으로 가는 링크가 보인다', async () => {
  stubFetch({ status: 404, code: 'POST_NOT_FOUND' })
  renderDetail()

  expect(await screen.findByRole('alert')).toBeDefined()
  expect(
    screen.getByRole('link', { name: '공지 목록으로' }).getAttribute('href'),
  ).toBe('/notice')
})

test('글 번호가 숫자가 아니면 서버에 묻지 않는다', async () => {
  // 경로 변수는 1 이상의 정수만 받는다 (board backend 4-2-2).
  const spy = stubFetch(detail)
  renderDetail({ path: '/notice/abc' })

  expect(await screen.findByRole('alert')).toBeDefined()
  expect(spy).not.toHaveBeenCalled()
})

test('불러오기가 실패하면 목록으로 돌아갈 길을 준다', async () => {
  stubFetch({ status: 500 })
  renderDetail()

  expect(await screen.findByRole('alert')).toBeDefined()
  expect(screen.getByRole('link', { name: '공지 목록으로' })).toBeDefined()
})

/* ---- 수정과 삭제 버튼 (#33) ---- */

test('방문자에게는 수정과 삭제 버튼이 없다', async () => {
  stubFetch(detail)
  renderDetail()

  await screen.findByText('홍길동')
  expect(screen.queryByRole('link', { name: '공지 고치기' })).toBeNull()
  expect(screen.queryByRole('button', { name: '공지 삭제' })).toBeNull()
})

test('운영진이 아닌 동아리원에게는 수정과 삭제 버튼이 없다', async () => {
  stubFetch(detail)
  renderDetail({ user: makeUser('MEMBER', 7) })

  await screen.findByText('홍길동')
  expect(screen.queryByRole('link', { name: '공지 고치기' })).toBeNull()
  expect(screen.queryByRole('button', { name: '공지 삭제' })).toBeNull()
})

test('작성자인 운영진에게는 수정과 삭제 버튼이 보인다', async () => {
  stubFetch(detail)
  renderDetail({ user: makeUser('STAFF', 7) })

  const edit = await screen.findByRole('link', { name: '공지 고치기' })
  expect(edit.getAttribute('href')).toBe('/notice/42/edit')
  expect(screen.getByRole('button', { name: '공지 삭제' })).toBeDefined()
})

test('남의 공지에는 운영진에게도 버튼이 없다', async () => {
  stubFetch(detail)
  renderDetail({ user: makeUser('STAFF', 9) })

  await screen.findByText('홍길동')
  expect(screen.queryByRole('button', { name: '공지 삭제' })).toBeNull()
})

test('관리자에게는 남의 공지에도 버튼이 보인다', async () => {
  stubFetch(detail)
  renderDetail({ user: makeUser('ADMIN', 9) })

  expect(await screen.findByRole('button', { name: '공지 삭제' })).toBeDefined()
})

test('삭제는 확인 창을 거친다', async () => {
  // 위험 버튼은 누른 뒤 한 번 더 확인한다 (디자인 시스템 6-1).
  const spy = stubFetch(detail)
  renderDetail({ user: makeUser('STAFF', 7) })

  fireEvent.click(await screen.findByRole('button', { name: '공지 삭제' }))
  expect(screen.getByRole('dialog')).toBeDefined()

  // 확인 창을 띄우기만 해서는 아무것도 지우지 않는다.
  expect(
    spy.mock.calls.filter((call) => call[1]?.method === 'DELETE'),
  ).toHaveLength(0)
})

test('확인 창에서 취소하면 지우지 않는다', async () => {
  const spy = stubFetch(detail)
  renderDetail({ user: makeUser('STAFF', 7) })

  fireEvent.click(await screen.findByRole('button', { name: '공지 삭제' }))
  fireEvent.click(screen.getByRole('button', { name: '취소' }))

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(
    spy.mock.calls.filter((call) => call[1]?.method === 'DELETE'),
  ).toHaveLength(0)
})

test('확인하면 지우고 목록으로 돌아간다', async () => {
  const spy = stubFetch(detail)
  renderDetail({ user: makeUser('STAFF', 7) })

  fireEvent.click(await screen.findByRole('button', { name: '공지 삭제' }))
  fireEvent.click(screen.getByRole('button', { name: '삭제' }))

  expect(await screen.findByText('공지 목록 자리')).toBeDefined()
  const deletes = spy.mock.calls.filter((call) => call[1]?.method === 'DELETE')
  expect(deletes).toHaveLength(1)
  expect(deletes[0][0]).toBe('/api/v1/notices/42')
})

test('권한이 없어 지우지 못하면 안내가 보이고 글은 그대로다', async () => {
  stubFetch(detail, { status: 403, code: 'POST_FORBIDDEN' })
  renderDetail({ user: makeUser('STAFF', 7) })

  fireEvent.click(await screen.findByRole('button', { name: '공지 삭제' }))
  fireEvent.click(screen.getByRole('button', { name: '삭제' }))

  expect(await screen.findByRole('alert')).toHaveProperty(
    'textContent',
    '이 공지를 지울 권한이 없습니다.',
  )
  expect(
    screen.getByRole('heading', { name: '11월 정기 세미나 안내' }),
  ).toBeDefined()
})

test('이미 지워진 공지면 목록으로 보낸다', async () => {
  stubFetch(detail, { status: 404, code: 'POST_NOT_FOUND' })
  renderDetail({ user: makeUser('STAFF', 7) })

  fireEvent.click(await screen.findByRole('button', { name: '공지 삭제' }))
  fireEvent.click(screen.getByRole('button', { name: '삭제' }))

  await waitFor(() => {
    expect(screen.getByText('공지 목록 자리')).toBeDefined()
  })
})
