import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, expect, test, vi } from 'vitest'
import { NoticeDetailPage } from './NoticeDetailPage'
import type { Notice } from './types'

const detail: Notice = {
  id: 42,
  title: '11월 정기 세미나 안내',
  content: '일시: 11월 14일 19시\n장소: 동아리방',
  author: { id: 7, name: '홍길동' },
  createdAt: '2026-11-07T09:30:00Z',
  updatedAt: '2026-11-07T09:30:00Z',
}

function stubFetch(body: Notice | { status: number; code?: string }) {
  const spy = vi.fn(() => {
    if ('status' in body) {
      return Promise.resolve(
        new Response(JSON.stringify({ code: body.code ?? 'UNKNOWN' }), {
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

function renderDetail(path = '/notice/42') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/notice/:noticeId" element={<NoticeDetailPage />} />
      </Routes>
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
  renderDetail('/notice/abc')

  expect(await screen.findByRole('alert')).toBeDefined()
  expect(spy).not.toHaveBeenCalled()
})

test('불러오기가 실패하면 목록으로 돌아갈 길을 준다', async () => {
  stubFetch({ status: 500 })
  renderDetail()

  expect(await screen.findByRole('alert')).toBeDefined()
  expect(screen.getByRole('link', { name: '공지 목록으로' })).toBeDefined()
})
