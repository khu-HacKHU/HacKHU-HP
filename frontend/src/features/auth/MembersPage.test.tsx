import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, test, vi } from 'vitest'
import { AuthContext } from '../../lib/authContext'
import { clearSession, setSession, type AuthUser } from '../../lib/session'
import { MembersPage } from './MembersPage'

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

/**
 * 호출할 때마다 응답을 새로 만든다.
 *
 * <p>`Response`의 본문은 한 번만 읽을 수 있다. 같은 객체를 돌려주면 두 번째 요청이
 * "body already read"로 깨진다. 이 화면은 역할을 바꾼 뒤 목록을 다시 받으므로 한 테스트에서
 * 같은 응답을 두 번 쓴다.
 */
function always(body: unknown, status = 200) {
  return () => Promise.resolve(json(body, status))
}

function makeUser(role: AuthUser['role'] = 'ADMIN', id = 1): AuthUser {
  return {
    id,
    email: 'admin@example.com',
    name: '관리자',
    role,
    mustChangePassword: false,
  }
}

function member(id: number, name: string, role: AuthUser['role'] = 'MEMBER') {
  return {
    id,
    email: `user${id}@example.com`,
    name,
    role,
    createdAt: '2026-11-05T09:30:00Z',
    approvedAt: '2026-11-06T09:30:00Z',
  }
}

function pageOf(content: unknown[], totalPages = 1, page = 0) {
  return { content, page, size: 20, totalElements: content.length, totalPages }
}

function renderPage(
  user: AuthUser | null,
  { restoring = false }: { restoring?: boolean } = {},
) {
  if (user !== null) setSession({ user, accessToken: 'token-1' })
  return render(
    <AuthContext.Provider
      value={{
        session: user === null ? null : { user, accessToken: 'token-1' },
        restoring,
      }}
    >
      <MemoryRouter>
        <MembersPage />
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

function sentBy(spy: ReturnType<typeof vi.fn>, method: string) {
  return spy.mock.calls.filter(
    (call) => ((call[1] as { method?: string })?.method ?? 'GET') === method,
  )
}

function bodyOf(call: unknown[]): Record<string, unknown> {
  const init = call[1] as { body?: string }
  if (typeof init?.body !== 'string') {
    throw new Error('요청에 본문이 없습니다.')
  }
  return JSON.parse(init.body) as Record<string, unknown>
}

function inDialog(label: string): HTMLButtonElement {
  const dialog = screen.getByRole('dialog')
  const found = [...dialog.querySelectorAll('button')].find(
    (it) => it.textContent === label,
  )
  if (found === undefined) {
    throw new Error(`확인 창에 "${label}" 버튼이 없습니다.`)
  }
  return found
}

afterEach(() => {
  vi.restoreAllMocks()
  clearSession()
})

// ---------------- 권한 (USER-STORIES 4절, 디자인 시스템 7절) ----------------

test('관리자는 역할을 고르고 바꿀 수 있다', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation(always(pageOf([member(17, '홍길동')]))),
  )
  renderPage(makeUser('ADMIN'))

  expect(await screen.findByText('홍길동')).toBeDefined()
  expect(screen.getByLabelText('홍길동 님의 역할')).toBeDefined()
  expect(screen.getByRole('button', { name: '바꾸기' })).toBeDefined()
})

test('운영진은 목록은 보지만 역할을 바꿀 수 없다', async () => {
  // 디자인 시스템 7절: 회원 관리 메뉴는 운영진 이상, 역할 변경은 관리자.
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation(always(pageOf([member(17, '홍길동')]))),
  )
  renderPage(makeUser('STAFF', 2))

  expect(await screen.findByText('홍길동')).toBeDefined()
  expect(screen.queryByLabelText('홍길동 님의 역할')).toBeNull()
  expect(screen.queryByRole('button', { name: '바꾸기' })).toBeNull()
  expect(screen.getByText(/역할 변경은 관리자만 할 수 있습니다/)).toBeDefined()
})

test('동아리원은 목록을 볼 수 없고 요청도 가지 않는다', async () => {
  const spy = vi.fn().mockImplementation(always(pageOf([])))
  vi.stubGlobal('fetch', spy)
  renderPage(makeUser('MEMBER', 3))

  expect(
    await screen.findByText(/운영진만 볼 수 있는 화면입니다/),
  ).toBeDefined()
  expect(spy).not.toHaveBeenCalled()
})

test('로그인 상태를 되살리는 중에는 권한 안내를 띄우지 않는다', () => {
  const spy = vi.fn().mockImplementation(always(pageOf([])))
  vi.stubGlobal('fetch', spy)
  renderPage(null, { restoring: true })

  expect(screen.queryByText(/운영진만 볼 수 있는/)).toBeNull()
  expect(spy).not.toHaveBeenCalled()
})

// ---------------- 목록과 거르기 (4-2-10) ----------------

test('처음에는 역할을 걸러 보내지 않는다', async () => {
  const spy = vi.fn().mockImplementation(always(pageOf([member(17, '홍길동')])))
  vi.stubGlobal('fetch', spy)
  renderPage(makeUser())
  await screen.findByText('홍길동')

  expect(String(spy.mock.calls[0][0])).not.toContain('role=')
})

test('역할로 거르면 그 역할만 받고 첫 쪽으로 돌아간다', async () => {
  const spy = vi
    .fn()
    .mockImplementation(always(pageOf([member(17, '홍길동')], 3)))
  vi.stubGlobal('fetch', spy)
  renderPage(makeUser())
  await screen.findByText('홍길동')

  fireEvent.click(screen.getByRole('button', { name: '다음' }))
  await waitFor(() =>
    expect(String(spy.mock.calls.at(-1)?.[0])).toContain('page=1'),
  )

  fireEvent.click(screen.getByRole('button', { name: '운영진' }))

  // 2쪽을 보던 중에 거르면 결과가 1쪽뿐일 수 있다. 쪽을 유지하면 빈 화면이 나온다.
  await waitFor(() => {
    const last = String(spy.mock.calls.at(-1)?.[0])
    expect(last).toContain('role=STAFF')
    expect(last).toContain('page=0')
  })
})

test('목록이 비면 없다고 알린다', async () => {
  vi.stubGlobal('fetch', vi.fn().mockImplementation(always(pageOf([]))))
  renderPage(makeUser())

  expect(await screen.findByText('해당하는 회원이 없습니다.')).toBeDefined()
})

test('목록을 받지 못하면 다시 시도를 준다', async () => {
  const spy = vi.fn().mockImplementation(always({}, 500))
  vi.stubGlobal('fetch', spy)
  renderPage(makeUser())

  expect(await screen.findByText(/목록을 불러오지 못했습니다/)).toBeDefined()
  spy.mockImplementation(always(pageOf([member(17, '홍길동')])))
  fireEvent.click(screen.getByRole('button', { name: '다시 시도' }))

  expect(await screen.findByText('홍길동')).toBeDefined()
})

test('승인 대기 회원은 역할을 바꾸지 못하고 가입 승인으로 보낸다', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockImplementation(always(pageOf([member(17, '홍길동', 'PENDING')]))),
  )
  renderPage(makeUser())
  await screen.findByText('홍길동')

  // 보내면 409 AUTH_TARGET_PENDING이다. 승인은 가입 승인 API로만 한다 (4-2-13).
  expect(screen.queryByLabelText('홍길동 님의 역할')).toBeNull()
  const link = screen.getByRole('link', { name: '가입 승인에서 처리' })
  expect(link.getAttribute('href')).toBe('/admin/approvals')
})

// ---------------- 역할 변경 (4-2-13) ----------------

async function openList(content = [member(17, '홍길동')], totalPages = 1) {
  const spy = vi.fn().mockImplementation(always(pageOf(content, totalPages)))
  vi.stubGlobal('fetch', spy)
  renderPage(makeUser())
  await screen.findByText(content[0].name)
  spy.mockClear()
  return spy
}

test('같은 역할이면 바꾸기를 누를 수 없다', async () => {
  await openList()
  const button = screen.getByRole('button', {
    name: '바꾸기',
  }) as HTMLButtonElement

  // 같은 역할로 보내면 서버가 아무것도 바꾸지 않고 성공을 준다. "바꿨습니다"가 거짓이 된다.
  expect(button.disabled).toBe(true)
  fireEvent.change(screen.getByLabelText('홍길동 님의 역할'), {
    target: { value: 'STAFF' },
  })
  expect(button.disabled).toBe(false)
})

test('고른 역할을 PUT으로 보낸다', async () => {
  const spy = await openList()
  spy.mockImplementationOnce(always({ ...member(17, '홍길동'), role: 'STAFF' }))
  spy.mockImplementation(always(pageOf([member(17, '홍길동', 'STAFF')])))

  fireEvent.change(screen.getByLabelText('홍길동 님의 역할'), {
    target: { value: 'STAFF' },
  })
  fireEvent.click(screen.getByRole('button', { name: '바꾸기' }))

  await waitFor(() => expect(sentBy(spy, 'PUT')).toHaveLength(1))
  const put = sentBy(spy, 'PUT')[0]
  expect(put[0]).toBe('/api/v1/admin/users/17/role')
  expect(bodyOf(put)).toEqual({ role: 'STAFF' })
  expect(
    await screen.findByText('홍길동 님을 운영진(으)로 바꿨습니다.'),
  ).toBeDefined()
})

test('바꾼 뒤 목록을 다시 받는다', async () => {
  const spy = await openList()
  spy.mockImplementationOnce(always({ ...member(17, '홍길동'), role: 'STAFF' }))
  spy.mockImplementation(always(pageOf([member(18, '김철수')])))

  fireEvent.change(screen.getByLabelText('홍길동 님의 역할'), {
    target: { value: 'STAFF' },
  })
  fireEvent.click(screen.getByRole('button', { name: '바꾸기' }))

  // 다시 받지 않으면 바뀐 역할이 화면에 반영되지 않는다.
  expect(await screen.findByText('김철수')).toBeDefined()
})

test('마지막 관리자는 내릴 수 없고 이유를 본다', async () => {
  const spy = await openList([member(17, '다른관리자', 'ADMIN')])
  spy.mockImplementationOnce(
    always({ code: 'AUTH_LAST_ADMIN', message: '' }, 409),
  )
  spy.mockImplementation(always(pageOf([member(17, '다른관리자', 'ADMIN')])))

  fireEvent.change(screen.getByLabelText('다른관리자 님의 역할'), {
    target: { value: 'MEMBER' },
  })
  fireEvent.click(screen.getByRole('button', { name: '바꾸기' }))

  expect(
    await screen.findByText(
      /활성 관리자가 한 명뿐이라 역할을 내릴 수 없습니다/,
    ),
  ).toBeDefined()
})

test('처리 도중 역할이 바뀌면 다시 시도하라고 알린다', async () => {
  const spy = await openList()
  spy.mockImplementationOnce(
    always({ code: 'AUTH_ROLE_CHANGE_CONFLICT', message: '' }, 409),
  )
  spy.mockImplementation(always(pageOf([member(17, '홍길동')])))

  fireEvent.change(screen.getByLabelText('홍길동 님의 역할'), {
    target: { value: 'STAFF' },
  })
  fireEvent.click(screen.getByRole('button', { name: '바꾸기' }))

  expect(await screen.findByText(/처리 도중 역할이 바뀌었습니다/)).toBeDefined()
})

test('탈퇴한 회원이면 찾을 수 없다고 알린다', async () => {
  const spy = await openList()
  spy.mockImplementationOnce(
    always({ code: 'AUTH_USER_NOT_FOUND', message: '' }, 404),
  )
  spy.mockImplementation(always(pageOf([])))

  fireEvent.change(screen.getByLabelText('홍길동 님의 역할'), {
    target: { value: 'STAFF' },
  })
  fireEvent.click(screen.getByRole('button', { name: '바꾸기' }))

  expect(await screen.findByText(/그 회원을 찾을 수 없습니다/)).toBeDefined()
})

// ---------------- 내 역할 ----------------

test('내 줄에는 (나)를 붙인다', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation(always(pageOf([member(1, '관리자', 'ADMIN')]))),
  )
  renderPage(makeUser('ADMIN', 1))

  // 자기 역할을 내리면 이 화면을 잃는다. 어느 줄이 자기인지 알아야 한다.
  expect(await screen.findByText('(나)')).toBeDefined()
})

test('내 역할은 확인 창을 먼저 띄우고 요청을 보내지 않는다', async () => {
  const spy = vi
    .fn()
    .mockImplementation(always(pageOf([member(1, '관리자', 'ADMIN')])))
  vi.stubGlobal('fetch', spy)
  renderPage(makeUser('ADMIN', 1))
  await screen.findByText('관리자')
  spy.mockClear()

  fireEvent.change(screen.getByLabelText('관리자 님의 역할'), {
    target: { value: 'MEMBER' },
  })
  fireEvent.click(screen.getByRole('button', { name: '바꾸기' }))

  expect(await screen.findByText('내 역할을 바꾸시겠습니까?')).toBeDefined()
  expect(sentBy(spy, 'PUT')).toHaveLength(0)
})

test('내 역할을 바꾸면 세션을 다시 맞춘다', async () => {
  const spy = vi
    .fn()
    .mockImplementation(always(pageOf([member(1, '관리자', 'ADMIN')])))
  vi.stubGlobal('fetch', spy)
  renderPage(makeUser('ADMIN', 1))
  await screen.findByText('관리자')
  spy.mockClear()

  spy.mockImplementationOnce(always({ ...member(1, '관리자'), role: 'MEMBER' }))
  // refresh 응답. 새 역할을 담아 돌려준다.
  spy.mockImplementationOnce(
    always({
      accessToken: 'token-2',
      tokenType: 'Bearer',
      expiresIn: 900,
      user: makeUser('MEMBER', 1),
    }),
  )
  spy.mockImplementation(always(pageOf([member(1, '관리자')])))

  fireEvent.change(screen.getByLabelText('관리자 님의 역할'), {
    target: { value: 'MEMBER' },
  })
  fireEvent.click(screen.getByRole('button', { name: '바꾸기' }))
  await screen.findByText('내 역할을 바꾸시겠습니까?')
  fireEvent.click(inDialog('바꾸기'))

  // 맞추지 않으면 쓸 수 없는 관리자 버튼이 화면에 남고 누르면 403이 된다.
  await waitFor(() =>
    expect(
      spy.mock.calls.some((call) => call[0] === '/api/v1/auth/refresh'),
    ).toBe(true),
  )
  expect(
    await screen.findByText('내 역할을 동아리원(으)로 바꿨습니다.'),
  ).toBeDefined()
})

test('내 역할 확인 창에서 그만두면 요청을 보내지 않는다', async () => {
  const spy = vi
    .fn()
    .mockImplementation(always(pageOf([member(1, '관리자', 'ADMIN')])))
  vi.stubGlobal('fetch', spy)
  renderPage(makeUser('ADMIN', 1))
  await screen.findByText('관리자')
  spy.mockClear()

  fireEvent.change(screen.getByLabelText('관리자 님의 역할'), {
    target: { value: 'MEMBER' },
  })
  fireEvent.click(screen.getByRole('button', { name: '바꾸기' }))
  await screen.findByText('내 역할을 바꾸시겠습니까?')
  fireEvent.click(inDialog('그만두기'))

  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(sentBy(spy, 'PUT')).toHaveLength(0)
})
