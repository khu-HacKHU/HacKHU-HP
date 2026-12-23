import {
  fireEvent,
  render,
  screen,
  within,
  waitFor,
} from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, test, vi } from 'vitest'
import { AuthContext } from '../../lib/authContext'
import {
  clearSession,
  setSession,
  getSession,
  type AuthUser,
} from '../../lib/session'
import { ProfilePage } from './ProfilePage'

function setup(
  role: AuthUser['role'] | 'guest' = 'MEMBER',
  createdAt = '2026-03-08T21:13:00Z',
) {
  const user: AuthUser = {
    id: 123,
    name: '테스트',
    role: role === 'guest' ? 'PENDING' : role,
    email: 'member@example.com',
    mustChangePassword: false,
  }
  const session =
    role === 'guest' ? null : { user, accessToken: crypto.randomUUID() }
  setSession(session)
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ ...user, createdAt }))
  vi.stubGlobal('fetch', fetcher)
  render(
    <MemoryRouter>
      <AuthContext.Provider value={{ session, restoring: false }}>
        <ProfilePage />
      </AuthContext.Provider>
    </MemoryRouter>,
  )
  return fetcher
}
afterEach(() => {
  clearSession()
  vi.unstubAllGlobals()
})
test('로그인하기 전에는 회원 정보를 조회하지 않는다', () => {
  const fetcher = setup('guest')
  expect(screen.getByRole('link').getAttribute('href')).toBe('/login')
  expect(fetcher).not.toHaveBeenCalled()
})
test('가입일을 읽지 못해도 화면을 그린다', async () => {
  setup('MEMBER', '')
  await screen.findByRole('button', { name: '회원 탈퇴' })
  expect(screen.getByText('-', { selector: 'time' })).toBeDefined()
})
test.each(['MEMBER', 'STAFF', 'ADMIN'] as const)(
  '%s 회원증에는 White Hacker가 보인다',
  async (role) => {
    setup(role)
    await screen.findByRole('button', { name: '회원 탈퇴' })
    expect(!!screen.queryByText(/관리자가 본인 한 명뿐이면/)).toBe(
      role === 'ADMIN',
    )
    expect(await screen.findByAltText('White Hacker')).toBeDefined()
    expect(screen.getByText('2026년 3월 9일')).toBeDefined()
    fireEvent.click(screen.getByText('회원증 뒷면 보기'))
    expect(
      screen
        .getByText(/글을 읽고 쓸 수 있어요/)
        .parentElement?.getAttribute('aria-hidden'),
    ).toBe('false')
  },
)
test('승인 대기 회원은 이름과 공개 글 안내만 확인할 수 있다', async () => {
  setup('PENDING')
  fireEvent.click(await screen.findByText('회원증 뒷면 보기'))
  expect(screen.queryByAltText('White Hacker')).toBeNull()
  expect(screen.getByText(/공개된 글만/)).toBeDefined()
})
test('비밀번호 변경을 취소하면 입력값과 표시 상태를 초기화한다', async () => {
  setup()
  const button = await screen.findByText('비밀번호 변경')
  fireEvent.click(button)
  const editor = within(document.getElementById('password-editor')!)
  fireEvent.change(editor.getByLabelText('현재 비밀번호'), {
    target: { value: crypto.randomUUID() },
  })
  fireEvent.click(editor.getByLabelText('현재 비밀번호 보기'))
  fireEvent.click(editor.getByText('취소'))
  fireEvent.click(button)
  expect(editor.getByLabelText('현재 비밀번호')).toHaveProperty('value', '')
  expect(editor.getByLabelText('현재 비밀번호')).toHaveProperty(
    'type',
    'password',
  )
})
test('비밀번호를 바꾸면 새 세션을 사용한다', async () => {
  const fetcher = setup()
  const token = crypto.randomUUID()
  fetcher.mockResolvedValueOnce(
    Response.json({ user: getSession()?.user, accessToken: token }),
  )
  fireEvent.click(await screen.findByText('비밀번호 변경'))
  const editor = within(document.getElementById('password-editor')!)
  for (const label of ['현재 비밀번호', '새 비밀번호'])
    fireEvent.change(editor.getByLabelText(label), {
      target: { value: crypto.randomUUID() },
    })
  fireEvent.click(editor.getByText('변경하기'))
  await waitFor(() => expect(getSession()?.accessToken).toBe(token))
  expect(screen.getByText(/비밀번호를 변경했어요/)).toBeDefined()
})
test('마지막 관리자 탈퇴가 거절되면 로그인 상태를 유지한다', async () => {
  const fetcher = setup('ADMIN')
  fetcher.mockResolvedValueOnce(
    Response.json(
      { code: 'AUTH_LAST_ADMIN', message: '마지막 관리자' },
      { status: 409 },
    ),
  )
  const dialog = within(
    (await screen.findByText('탈퇴하기')).closest('dialog')!,
  )
  const session = getSession()
  fireEvent.change(dialog.getByLabelText('현재 비밀번호'), {
    target: { value: crypto.randomUUID() },
  })
  fireEvent.click(dialog.getByText('탈퇴하기'))
  expect(await dialog.findByText(/마지막 관리자는/)).toBeDefined()
  expect(getSession()).toBe(session)
})
