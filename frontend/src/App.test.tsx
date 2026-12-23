import { render, screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import App from './App.tsx'
import { clearSession } from './lib/session'

afterEach(() => {
  vi.restoreAllMocks()
  clearSession()
  window.history.pushState({}, '', '/')
})

// App이 뜰 때 AuthProvider가 refresh를 한 번 부르고, 첫 화면의 갤러리가 목록을 받는다.
function stubFetch() {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      if (String(url) === '/api/v1/auth/refresh') {
        return Promise.resolve(new Response(null, { status: 401 }))
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            content: [],
            page: 0,
            size: 20,
            totalElements: 0,
            totalPages: 0,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
    }),
  )
}

test('첫 화면에 동아리 이름이 보인다', async () => {
  stubFetch()
  render(<App />)
  // 헤더의 로고는 첫 화면으로 가는 링크다 (디자인 시스템 7절).
  expect(await screen.findByRole('link', { name: 'HacKHU' })).toBeDefined()
})

test('로그인하지 않으면 헤더에 로그인, 가입하기가 보인다', async () => {
  stubFetch()
  render(<App />)
  // 첫 화면도 같은 이름의 가입 버튼을 두므로 헤더 안으로 범위를 좁힌다.
  const header = await screen.findByRole('banner')
  expect(within(header).getByRole('link', { name: '로그인' })).toBeDefined()
  expect(within(header).getByRole('link', { name: '가입하기' })).toBeDefined()
})

test('/about 주소로 들어오면 동아리 소개 화면이 보인다', async () => {
  stubFetch()
  window.history.pushState({}, '', '/about')
  render(<App />)
  expect(
    await screen.findByRole('heading', { name: '경희대학교 정보보안 동아리' }),
  ).toBeDefined()
})

test('첫 화면에 메인 화면이 보인다', async () => {
  stubFetch()
  window.history.pushState({}, '', '/')
  render(<App />)
  // 워드마크는 그림처럼 쓰므로 화면 읽기 프로그램에 들려주는 글로 찾는다.
  expect(
    await screen.findByRole('heading', {
      name: '경희대학교 최초의 정보보안 동아리 HacKHU',
    }),
  ).toBeDefined()
})

test('메인 화면의 최근 공지는 상세로 가는 링크다', async () => {
  // 메인 화면이 공지를 보여 주고 갈 곳이 없으면 막다른 길이 된다 (#30).
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      const path = String(url)
      if (path === '/api/v1/auth/refresh') {
        return Promise.resolve(new Response(null, { status: 401 }))
      }
      const content = path.startsWith('/api/v1/notices')
        ? [
            {
              id: 42,
              title: '11월 정기 세미나 안내',
              createdAt: '2026-11-07T09:30:00Z',
            },
          ]
        : []
      return Promise.resolve(
        new Response(
          JSON.stringify({
            content,
            page: 0,
            size: 20,
            totalElements: content.length,
            totalPages: content.length,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
    }),
  )
  window.history.pushState({}, '', '/')
  render(<App />)

  const link = await screen.findByRole('link', {
    name: /11월 정기 세미나 안내/,
  })
  expect(link.getAttribute('href')).toBe('/notice/42')
})

test('/notice 주소로 들어오면 공지 목록 화면이 보인다', async () => {
  stubFetch()
  window.history.pushState({}, '', '/notice')
  render(<App />)
  expect(await screen.findByRole('heading', { name: '공지' })).toBeDefined()
  // 로그인하지 않은 방문자에게도 목록이 보인다 (board USER-STORIES 2절).
  expect(await screen.findByText('아직 공지가 없습니다.')).toBeDefined()
})

test('/me 직접 방문 시 세션을 복원하고 계정 정보를 조회한다', async () => {
  const user = {
    id: 15,
    name: '테스트',
    role: 'MEMBER',
    email: 'member@example.com',
    mustChangePassword: false,
  }
  const fetcher = vi.fn(async (url: string) => {
    if (String(url) === '/api/v1/auth/refresh')
      return Response.json({ user, accessToken: crypto.randomUUID() })
    if (String(url) === '/api/v1/users/me')
      return Response.json({ ...user, createdAt: '2026-03-08T21:13:00Z' })
    return new Response(null, { status: 404 })
  })
  vi.stubGlobal('fetch', fetcher)
  window.history.pushState({}, '', '/me')
  render(<App />)
  expect(await screen.findByText(user.email)).toBeDefined()
  expect(screen.getByAltText('White Hacker')).toBeDefined()
  expect(screen.getByRole('button', { name: '회원 탈퇴' })).toBeDefined()
})

test('/me 비로그인 방문 시 준비 화면 대신 로그인 링크를 제공한다', async () => {
  stubFetch()
  window.history.pushState({}, '', '/me')
  render(<App />)
  const main = within(screen.getByRole('main'))
  expect(
    (await main.findByRole('link', { name: '로그인하기' })).getAttribute(
      'href',
    ),
  ).toBe('/login')
})
