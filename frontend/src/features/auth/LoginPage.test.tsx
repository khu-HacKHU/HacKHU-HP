import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, expect, test, vi } from 'vitest'
import { clearSession, getSession } from '../../lib/session'
import { LoginPage } from './LoginPage'

function json(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })
}

const tokenBody = {
  accessToken: 'token-1',
  tokenType: 'Bearer',
  expiresIn: 900,
  user: {
    id: 7,
    email: 'member@example.com',
    name: '홍길동',
    role: 'MEMBER',
    mustChangePassword: false,
  },
}

function renderPage() {
  return render(
    <MemoryRouter>
      <LoginPage />
    </MemoryRouter>,
  )
}

function fill(email: string, password: string) {
  fireEvent.change(screen.getByLabelText('이메일'), {
    target: { value: email },
  })
  fireEvent.change(screen.getByLabelText('비밀번호'), {
    target: { value: password },
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  clearSession()
})

test('이름표가 있는 입력창 두 개가 보인다', () => {
  renderPage()
  // placeholder를 이름표 대신 쓰지 않는다 (디자인 시스템 6-2).
  expect(screen.getByLabelText('이메일')).toBeDefined()
  expect(screen.getByLabelText('비밀번호')).toBeDefined()
})

test('비어 있으면 버튼을 누를 수 없다', () => {
  renderPage()
  const button = screen.getByRole('button', { name: '로그인' })
  expect(button).toHaveProperty('disabled', true)

  fill('member@example.com', 'Password!234')
  expect(button).toHaveProperty('disabled', false)
})

test('성공하면 세션이 세워진다', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(tokenBody)))
  renderPage()

  fill('member@example.com', 'Password!234')
  fireEvent.click(screen.getByRole('button', { name: '로그인' }))

  await waitFor(() => expect(getSession()?.user.id).toBe(7))
})

test('실패하면 안내가 보이고 이유를 가리지 않는다', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValue(
        json({ code: 'AUTH_INVALID_CREDENTIALS', message: '서버 메시지' }, 401),
      ),
  )
  renderPage()

  fill('nobody@example.com', 'wrong')
  fireEvent.click(screen.getByRole('button', { name: '로그인' }))

  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe('이메일 또는 비밀번호가 올바르지 않습니다.')
  // 계정이 있는지 알려 주는 문구가 섞이면 안 된다 (auth 4-2-4).
  expect(alert.textContent).not.toContain('이메일이 없')
  expect(alert.textContent).not.toContain('비밀번호가 틀')
  expect(getSession()).toBeNull()
})

test('429면 몇 초 뒤에 다시 시도할지 알려 준다', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValue(
        json({ code: 'TOO_MANY_REQUESTS' }, 429, { 'Retry-After': '30' }),
      ),
  )
  renderPage()

  fill('member@example.com', 'Password!234')
  fireEvent.click(screen.getByRole('button', { name: '로그인' }))

  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toContain('30초')
})

test('연결 실패도 안내로 바꾼다', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
  renderPage()

  fill('member@example.com', 'Password!234')
  fireEvent.click(screen.getByRole('button', { name: '로그인' }))

  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toContain('연결하지 못했습니다')
})

test('이메일 지우기와 비밀번호 표시가 입력 상태에 반영된다', () => {
  renderPage()
  const email = screen.getByLabelText('이메일')
  fireEvent.change(email, { target: { value: 'bad' } })
  fireEvent.blur(email)
  expect(email.getAttribute('aria-invalid')).toBe('true')
  fireEvent.click(screen.getByRole('button', { name: '이메일 지우기' }))
  expect(email).toHaveProperty('value', '')
  expect(document.activeElement).toBe(email)
  const toggle = screen.getByRole('button', { name: '비밀번호 표시' })
  fireEvent.click(toggle)
  expect(screen.getByLabelText('비밀번호')).toHaveProperty('type', 'text')
  fireEvent.click(toggle)
  expect(screen.getByLabelText('비밀번호')).toHaveProperty('type', 'password')
})

test.each([
  [true, false, '비밀번호 변경'],
  [false, true, '홈'],
  [false, false, '로그인 완료'],
] as const)(
  '임시 비밀번호 %s, 동작 줄이기 %s 상태에서 %s 화면을 연다',
  async (mustChangePassword, reduced, title) => {
    vi.stubGlobal('matchMedia', () => ({ matches: reduced }))
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        json({
          ...tokenBody,
          user: { ...tokenBody.user, mustChangePassword },
        }),
      ),
    )
    render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/password" element={<h1>비밀번호 변경</h1>} />
          <Route path="/" element={<h1>홈</h1>} />
        </Routes>
      </MemoryRouter>,
    )
    fill(tokenBody.user.email, crypto.randomUUID())
    fireEvent.click(screen.getByRole('button', { name: '로그인' }))
    expect(await screen.findByRole('heading', { name: title })).toBeDefined()
  },
)
