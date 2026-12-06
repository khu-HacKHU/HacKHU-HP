import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, expect, test, vi } from 'vitest'
import type { AuthUser } from '../../lib/session'
import { NoticeFormPage } from './NoticeFormPage'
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

type Fail = { status: number; code?: string; errors?: unknown }

/** GET은 notice를, POST와 PUT은 onSave가 돌려주는 것을 쓴다. */
function stubFetch(notice: Notice | Fail, onSave?: Notice | Fail) {
  const spy = vi.fn((_url: string, init?: { method?: string }) => {
    const method = init?.method ?? 'GET'
    const body = method === 'GET' ? notice : (onSave ?? detail)
    if ('status' in body) {
      return Promise.resolve(
        new Response(
          JSON.stringify({ code: body.code ?? 'UNKNOWN', errors: body.errors }),
          {
            status: body.status,
            headers: { 'Content-Type': 'application/json' },
          },
        ),
      )
    }
    return Promise.resolve(
      new Response(JSON.stringify(body), {
        status: method === 'POST' ? 201 : 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
  })
  vi.stubGlobal('fetch', spy)
  return spy
}

function renderForm({
  path = '/notice/new',
  user = null as AuthUser | null,
  restoring = false,
} = {}) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <WithAuth user={user} restoring={restoring}>
        <Routes>
          <Route path="/notice/new" element={<NoticeFormPage />} />
          <Route
            path="/notice/:noticeId/edit"
            element={<NoticeFormPage editing />}
          />
          <Route path="/notice/:noticeId" element={<p>공지 상세 자리</p>} />
          <Route path="/notice" element={<p>공지 목록 자리</p>} />
        </Routes>
      </WithAuth>
    </MemoryRouter>,
  )
}

function fill(title: string, content: string) {
  fireEvent.change(screen.getByLabelText('제목'), { target: { value: title } })
  fireEvent.change(screen.getByLabelText('본문'), {
    target: { value: content },
  })
}

type FetchSpy = ReturnType<typeof stubFetch>

/** 그 메서드로 보낸 요청 수. */
function countOf(spy: FetchSpy, method: string): number {
  return spy.mock.calls.filter((call) => call[1]?.method === method).length
}

/** 그 메서드로 보낸 요청의 주소와 본문. 없으면 던진다. */
function sentBy(
  spy: FetchSpy,
  method: string,
): { url: string; body: Record<string, string> } {
  const call = spy.mock.calls.find((it) => it[1]?.method === method)
  if (call === undefined) {
    throw new Error(`${method} 요청이 없습니다.`)
  }
  const [url, init] = call
  return {
    url,
    body: JSON.parse((init as { body: string }).body) as Record<string, string>,
  }
}

beforeEach(() => {
  vi.unstubAllGlobals()
})

/* ---- 쓰기 ---- */

test('운영진에게는 쓰기 폼이 보인다', () => {
  stubFetch(detail)
  renderForm({ user: makeUser('STAFF') })

  expect(screen.getByRole('heading', { name: '공지 쓰기' })).toBeDefined()
  expect(screen.getByLabelText('제목')).toBeDefined()
  expect(screen.getByLabelText('본문')).toBeDefined()
})

test('운영진이 아니면 폼 대신 안내가 보인다', () => {
  stubFetch(detail)
  renderForm({ user: makeUser('MEMBER') })

  expect(screen.getByRole('alert').textContent).toBe(
    '공지는 운영진만 쓸 수 있습니다.',
  )
  expect(screen.queryByLabelText('제목')).toBeNull()
})

test('로그인하지 않으면 폼이 보이지 않는다', () => {
  stubFetch(detail)
  renderForm()

  expect(screen.queryByLabelText('제목')).toBeNull()
})

test('복구가 끝나기 전에는 아무것도 보여 주지 않는다', () => {
  stubFetch(detail)
  renderForm({ user: makeUser('STAFF'), restoring: true })

  // 안내가 깜빡이면 쓸 수 있는 사람이 못 쓰는 줄 안다.
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.queryByLabelText('제목')).toBeNull()
})

test('제목이나 본문이 비면 올릴 수 없다', () => {
  stubFetch(detail)
  renderForm({ user: makeUser('STAFF') })

  const submit = screen.getByRole('button', { name: '공지 올리기' })
  expect((submit as HTMLButtonElement).disabled).toBe(true)

  fill('제목', '   ')
  expect((submit as HTMLButtonElement).disabled).toBe(true)

  fill('제목', '본문')
  expect((submit as HTMLButtonElement).disabled).toBe(false)
})

test('올리면 제목의 앞뒤 공백을 지워 보낸다', async () => {
  // 서버도 strip하지만 보내는 값을 맞춘다 (4-2-5).
  const spy = stubFetch(detail)
  renderForm({ user: makeUser('STAFF') })

  fill('  11월 정기 세미나 안내  ', '일시: 11월 14일 19시')
  fireEvent.click(screen.getByRole('button', { name: '공지 올리기' }))

  await waitFor(() => {
    expect(countOf(spy, 'POST')).toBe(1)
  })
  const sent = sentBy(spy, 'POST')
  expect(sent.url).toBe('/api/v1/notices')
  expect(sent.body).toEqual({
    title: '11월 정기 세미나 안내',
    content: '일시: 11월 14일 19시',
  })
})

test('올리고 나면 그 공지 상세로 간다', async () => {
  stubFetch(detail)
  renderForm({ user: makeUser('STAFF') })

  fill('제목', '본문')
  fireEvent.click(screen.getByRole('button', { name: '공지 올리기' }))

  expect(await screen.findByText('공지 상세 자리')).toBeDefined()
})

test('필드별 사유가 오면 그 입력창 옆에 붙인다', async () => {
  stubFetch(detail, {
    status: 400,
    code: 'INVALID_INPUT',
    errors: [{ field: 'title', reason: '제목을 입력해주세요.' }],
  })
  renderForm({ user: makeUser('STAFF') })

  fill('제목', '본문')
  fireEvent.click(screen.getByRole('button', { name: '공지 올리기' }))

  expect(await screen.findByText('제목을 입력해주세요.')).toBeDefined()
  expect(screen.getByLabelText('제목').getAttribute('aria-invalid')).toBe(
    'true',
  )
  // 사유를 입력창 옆에 붙였으면 위쪽 안내는 비운다.
  expect(screen.queryByRole('alert')).toBeNull()
})

test('사유 없는 실패는 위쪽 안내로 보여 준다', async () => {
  stubFetch(detail, { status: 500 })
  renderForm({ user: makeUser('STAFF') })

  fill('제목', '본문')
  fireEvent.click(screen.getByRole('button', { name: '공지 올리기' }))

  expect(await screen.findByRole('alert')).toBeDefined()
})

/* ---- 고치기 ---- */

test('고치기 폼에는 원래 제목과 본문이 들어 있다', async () => {
  stubFetch(detail)
  renderForm({ path: '/notice/42/edit', user: makeUser('STAFF', 7) })

  await waitFor(() => {
    expect((screen.getByLabelText('제목') as HTMLInputElement).value).toBe(
      '11월 정기 세미나 안내',
    )
  })
  expect((screen.getByLabelText('본문') as HTMLTextAreaElement).value).toBe(
    '일시: 11월 14일 19시\n장소: 동아리방',
  )
})

test('남의 공지는 운영진도 고칠 수 없다', async () => {
  stubFetch(detail)
  renderForm({ path: '/notice/42/edit', user: makeUser('STAFF', 9) })

  expect((await screen.findByRole('alert')).textContent).toBe(
    '이 공지를 고칠 권한이 없습니다.',
  )
  expect(screen.queryByLabelText('제목')).toBeNull()
})

test('관리자는 남의 공지도 고칠 수 있다', async () => {
  stubFetch(detail)
  renderForm({ path: '/notice/42/edit', user: makeUser('ADMIN', 9) })

  await waitFor(() => {
    expect(screen.getByLabelText('제목')).toBeDefined()
  })
  expect(screen.getByRole('heading', { name: '공지 고치기' })).toBeDefined()
})

test('없는 공지를 고치려 하면 안내가 보인다', async () => {
  stubFetch({ status: 404, code: 'POST_NOT_FOUND' })
  renderForm({ path: '/notice/42/edit', user: makeUser('STAFF', 7) })

  expect(await screen.findByRole('alert')).toBeDefined()
  expect(screen.queryByLabelText('제목')).toBeNull()
})

test('고치면 PUT으로 제목과 본문을 모두 보낸다', async () => {
  // 바꾸지 않는 값도 원래 값을 그대로 보낸다 (4-2-6).
  const spy = stubFetch(detail)
  renderForm({ path: '/notice/42/edit', user: makeUser('STAFF', 7) })

  await waitFor(() => {
    expect((screen.getByLabelText('제목') as HTMLInputElement).value).toBe(
      '11월 정기 세미나 안내',
    )
  })
  fireEvent.change(screen.getByLabelText('제목'), {
    target: { value: '12월 정기 세미나 안내' },
  })
  fireEvent.click(screen.getByRole('button', { name: '공지 고치기' }))

  await waitFor(() => {
    expect(countOf(spy, 'PUT')).toBe(1)
  })
  const sent = sentBy(spy, 'PUT')
  expect(sent.url).toBe('/api/v1/notices/42')
  expect(sent.body).toEqual({
    title: '12월 정기 세미나 안내',
    content: '일시: 11월 14일 19시\n장소: 동아리방',
  })
})
