import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, test, vi } from 'vitest'
import { AuthContext } from '../../lib/authContext'
import { clearSession, setSession, type AuthUser } from '../../lib/session'
import { MyAccountPage } from './MyAccountPage'

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function makeUser(
  role: AuthUser['role'] = 'MEMBER',
  mustChangePassword = false,
): AuthUser {
  return {
    id: 7,
    email: 'member@example.com',
    name: '홍길동',
    role,
    mustChangePassword,
  }
}

function myInfo(user: AuthUser) {
  return { ...user, createdAt: '2026-11-05T09:30:00Z' }
}

/**
 * 로그인 상태를 Context로 직접 넣는다.
 *
 * <p>AuthProvider를 쓰면 화면이 뜰 때 refresh 응답을 먼저 흉내내야 해서, 이 화면이 보내는
 * 요청과 섞인다. 여기서 보고 싶은 것은 이 화면의 요청이다.
 */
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
        <MyAccountPage />
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

/** 그 메서드로 보낸 요청들. 보낸 적이 없으면 빈 배열이다. */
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

function fieldOf(name: string): HTMLInputElement {
  return screen.getByLabelText(name) as HTMLInputElement
}

afterEach(() => {
  vi.restoreAllMocks()
  clearSession()
})

// ---------------- 조회 (4-2-7) ----------------

test('이메일, 이름, 역할, 가입일을 보여 준다', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(json(myInfo(makeUser('STAFF')))),
  )
  renderPage(makeUser('STAFF'))

  expect(await screen.findByText('member@example.com')).toBeDefined()
  expect(screen.getByText('홍길동')).toBeDefined()
  expect(screen.getByText('운영진')).toBeDefined()
  expect(screen.getByText('2026-11-05')).toBeDefined()
})

test('로그인 상태를 되살리는 중에는 로그인 안내를 띄우지 않는다', () => {
  const spy = vi.fn().mockResolvedValue(json({}, 401))
  vi.stubGlobal('fetch', spy)
  renderPage(null, { restoring: true })

  // 복구가 끝나기 전에 안내를 띄우면 로그인한 사람에게도 잠깐 보인다.
  expect(screen.queryByText(/로그인해야 볼 수 있는/)).toBeNull()
  expect(spy).not.toHaveBeenCalled()
})

test('로그인하지 않았으면 로그인 안내와 링크를 보여 준다', async () => {
  const spy = vi.fn().mockResolvedValue(json({}, 401))
  vi.stubGlobal('fetch', spy)
  renderPage(null)

  expect(await screen.findByText(/로그인해야 볼 수 있는/)).toBeDefined()
  expect(screen.getByRole('link', { name: '로그인하러 가기' })).toBeDefined()
  // 토큰이 없으면 부를 필요가 없다. 401을 받으려고 부르지 않는다.
  expect(spy).not.toHaveBeenCalled()
})

test('내 정보를 받지 못하면 안내를 띄우고 폼을 그리지 않는다', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({}, 500)))
  renderPage(makeUser())

  expect(await screen.findByText(/불러오지 못했습니다/)).toBeDefined()
  expect(screen.queryByLabelText('지금 비밀번호')).toBeNull()
})

test('승인 대기 회원에게는 승인 대기 안내를 보여 준다', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(json(myInfo(makeUser('PENDING')))),
  )
  renderPage(makeUser('PENDING'))

  expect(
    await screen.findByText(/운영진이 승인하면 동아리원이 됩니다/),
  ).toBeDefined()
})

test('임시 비밀번호로 로그인했으면 비밀번호를 바꿔야 한다고 알린다', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(json(myInfo(makeUser('MEMBER', true)))),
  )
  renderPage(makeUser('MEMBER', true))

  expect(
    await screen.findByText(/임시 비밀번호로 로그인했습니다/),
  ).toBeDefined()
})

test('관리자에게는 마지막 관리자는 탈퇴할 수 없다고 미리 알린다', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(json(myInfo(makeUser('ADMIN')))),
  )
  renderPage(makeUser('ADMIN'))

  expect(
    await screen.findByText(/활성 관리자가 자기 한 명뿐이면/),
  ).toBeDefined()
})

// ---------------- 비밀번호 변경 (4-2-8) ----------------

async function openLoaded(user: AuthUser = makeUser()) {
  const spy = vi.fn().mockResolvedValue(json(myInfo(user)))
  vi.stubGlobal('fetch', spy)
  renderPage(user)
  await screen.findByText('member@example.com')
  spy.mockClear()
  return spy
}

test('세 칸을 다 채우기 전에는 바꾸기 버튼을 누를 수 없다', async () => {
  await openLoaded()
  const button = screen.getByRole('button', {
    name: '비밀번호 바꾸기',
  }) as HTMLButtonElement

  expect(button.disabled).toBe(true)
  fireEvent.change(fieldOf('지금 비밀번호'), {
    target: { value: 'old-pass-1' },
  })
  fireEvent.change(fieldOf('새 비밀번호'), { target: { value: 'new-pass-12' } })
  expect(button.disabled).toBe(true)
  fireEvent.change(fieldOf('새 비밀번호 확인'), {
    target: { value: 'new-pass-12' },
  })
  expect(button.disabled).toBe(false)
})

test('확인이 다르면 서버에 보내지 않고 새 비밀번호 칸에 사유를 붙인다', async () => {
  const spy = await openLoaded()

  fireEvent.change(fieldOf('지금 비밀번호'), {
    target: { value: 'old-pass-1' },
  })
  fireEvent.change(fieldOf('새 비밀번호'), { target: { value: 'new-pass-12' } })
  fireEvent.change(fieldOf('새 비밀번호 확인'), {
    target: { value: 'new-pass-13' },
  })
  fireEvent.click(screen.getByRole('button', { name: '비밀번호 바꾸기' }))

  expect(
    await screen.findByText('새 비밀번호와 확인이 다릅니다.'),
  ).toBeDefined()
  // 오타를 서버까지 보내면 바뀌어 버리고 본인도 못 들어온다.
  expect(sentBy(spy, 'PUT')).toHaveLength(0)
})

test('지금 비밀번호와 새 비밀번호를 PUT으로 보낸다', async () => {
  const spy = await openLoaded()
  spy.mockResolvedValue(
    json({
      accessToken: 'token-2',
      tokenType: 'Bearer',
      expiresIn: 900,
      user: makeUser(),
    }),
  )

  fireEvent.change(fieldOf('지금 비밀번호'), {
    target: { value: 'old-pass-1' },
  })
  fireEvent.change(fieldOf('새 비밀번호'), { target: { value: 'new-pass-12' } })
  fireEvent.change(fieldOf('새 비밀번호 확인'), {
    target: { value: 'new-pass-12' },
  })
  fireEvent.click(screen.getByRole('button', { name: '비밀번호 바꾸기' }))

  await waitFor(() => expect(sentBy(spy, 'PUT')).toHaveLength(1))
  const put = sentBy(spy, 'PUT')[0]
  expect(put[0]).toBe('/api/v1/users/me/password')
  expect(bodyOf(put)).toEqual({
    currentPassword: 'old-pass-1',
    newPassword: 'new-pass-12',
  })
})

test('바꾸면 안내를 띄우고 칸을 비운다', async () => {
  const spy = await openLoaded()
  spy.mockResolvedValue(
    json({
      accessToken: 'token-2',
      tokenType: 'Bearer',
      expiresIn: 900,
      user: makeUser(),
    }),
  )

  fireEvent.change(fieldOf('지금 비밀번호'), {
    target: { value: 'old-pass-1' },
  })
  fireEvent.change(fieldOf('새 비밀번호'), { target: { value: 'new-pass-12' } })
  fireEvent.change(fieldOf('새 비밀번호 확인'), {
    target: { value: 'new-pass-12' },
  })
  fireEvent.click(screen.getByRole('button', { name: '비밀번호 바꾸기' }))

  expect(await screen.findByText('비밀번호를 바꿨습니다.')).toBeDefined()
  // 비워 두지 않으면 바뀐 뒤에도 옛 비밀번호가 화면에 남는다.
  expect(fieldOf('지금 비밀번호').value).toBe('')
  expect(fieldOf('새 비밀번호').value).toBe('')
})

test('지금 비밀번호가 틀리면 그 칸에 사유를 붙인다', async () => {
  const spy = await openLoaded()
  spy.mockResolvedValue(
    json(
      {
        code: 'AUTH_WRONG_PASSWORD',
        message: '지금 비밀번호가 올바르지 않습니다.',
      },
      400,
    ),
  )

  fireEvent.change(fieldOf('지금 비밀번호'), {
    target: { value: 'wrong-pass1' },
  })
  fireEvent.change(fieldOf('새 비밀번호'), { target: { value: 'new-pass-12' } })
  fireEvent.change(fieldOf('새 비밀번호 확인'), {
    target: { value: 'new-pass-12' },
  })
  fireEvent.click(screen.getByRole('button', { name: '비밀번호 바꾸기' }))

  expect(
    await screen.findByText('지금 비밀번호가 올바르지 않습니다.'),
  ).toBeDefined()
  expect(fieldOf('지금 비밀번호').getAttribute('aria-invalid')).toBe('true')
  // 400이라 토큰 문제로 오해해 refresh를 부르지 않는다 (4-2-8).
  expect(sentBy(spy, 'POST')).toHaveLength(0)
})

test('새 비밀번호가 규칙에 맞지 않으면 그 칸에 사유를 붙인다', async () => {
  const spy = await openLoaded()
  spy.mockResolvedValue(
    json(
      {
        code: 'INVALID_INPUT',
        message: '입력값이 올바르지 않습니다.',
        errors: [
          {
            field: 'newPassword',
            reason: '비밀번호는 10자 이상 64자 이하로 입력해주세요.',
          },
        ],
      },
      400,
    ),
  )

  fireEvent.change(fieldOf('지금 비밀번호'), {
    target: { value: 'old-pass-1' },
  })
  fireEvent.change(fieldOf('새 비밀번호'), { target: { value: 'short' } })
  fireEvent.change(fieldOf('새 비밀번호 확인'), { target: { value: 'short' } })
  fireEvent.click(screen.getByRole('button', { name: '비밀번호 바꾸기' }))

  expect(
    await screen.findByText('비밀번호는 10자 이상 64자 이하로 입력해주세요.'),
  ).toBeDefined()
  // 항목별 사유를 보여 줬으면 위쪽 안내는 비운다.
  expect(screen.queryByText('입력한 내용을 다시 확인해 주세요.')).toBeNull()
})

test('요청이 많으면 다시 시도할 시각을 알려 준다', async () => {
  const spy = await openLoaded()
  spy.mockResolvedValue(
    new Response(JSON.stringify({ code: 'TOO_MANY_REQUESTS', message: '' }), {
      status: 429,
      headers: { 'Content-Type': 'application/json', 'Retry-After': '30' },
    }),
  )

  fireEvent.change(fieldOf('지금 비밀번호'), {
    target: { value: 'old-pass-1' },
  })
  fireEvent.change(fieldOf('새 비밀번호'), { target: { value: 'new-pass-12' } })
  fireEvent.change(fieldOf('새 비밀번호 확인'), {
    target: { value: 'new-pass-12' },
  })
  fireEvent.click(screen.getByRole('button', { name: '비밀번호 바꾸기' }))

  expect(
    await screen.findByText('요청이 많습니다. 30초 뒤에 다시 시도해 주세요.'),
  ).toBeDefined()
})

// ---------------- 탈퇴 (4-2-9) ----------------

test('탈퇴하기를 누르기 전에는 비밀번호 칸을 그리지 않는다', async () => {
  await openLoaded()

  // 비밀번호 칸은 비밀번호 변경 폼의 것 하나만 있다.
  expect(screen.getAllByLabelText('지금 비밀번호')).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: '탈퇴하기' }))
  expect(screen.getAllByLabelText('지금 비밀번호')).toHaveLength(2)
})

test('비밀번호를 채우기 전에는 두 번째 탈퇴하기를 누를 수 없다', async () => {
  await openLoaded()
  fireEvent.click(screen.getByRole('button', { name: '탈퇴하기' }))

  const buttons = screen.getAllByRole('button', {
    name: '탈퇴하기',
  }) as HTMLButtonElement[]
  expect(buttons).toHaveLength(1)
  expect(buttons[0].disabled).toBe(true)
})

test('확인 창을 띄우기만 해서는 아무 요청도 보내지 않는다', async () => {
  const spy = await openLoaded()
  fireEvent.click(screen.getByRole('button', { name: '탈퇴하기' }))
  fireEvent.change(screen.getAllByLabelText('지금 비밀번호')[1], {
    target: { value: 'old-pass-1' },
  })
  fireEvent.click(screen.getByRole('button', { name: '탈퇴하기' }))

  expect(await screen.findByText('정말 탈퇴하시겠습니까?')).toBeDefined()
  expect(sentBy(spy, 'DELETE')).toHaveLength(0)
})

test('확인 창에서 그만두면 요청을 보내지 않는다', async () => {
  const spy = await openLoaded()
  fireEvent.click(screen.getByRole('button', { name: '탈퇴하기' }))
  fireEvent.change(screen.getAllByLabelText('지금 비밀번호')[1], {
    target: { value: 'old-pass-1' },
  })
  fireEvent.click(screen.getByRole('button', { name: '탈퇴하기' }))
  await screen.findByText('정말 탈퇴하시겠습니까?')

  // 확인 창 안의 그만두기다. 창 밖의 그만두기와 이름이 같아 창 안에서 찾는다.
  const dialog = screen.getByRole('dialog')
  fireEvent.click(
    [...dialog.querySelectorAll('button')].find(
      (it) => it.textContent === '그만두기',
    ) as HTMLButtonElement,
  )

  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(sentBy(spy, 'DELETE')).toHaveLength(0)
})

async function confirmWithdrawal(spy: ReturnType<typeof vi.fn>) {
  fireEvent.click(screen.getByRole('button', { name: '탈퇴하기' }))
  fireEvent.change(screen.getAllByLabelText('지금 비밀번호')[1], {
    target: { value: 'old-pass-1' },
  })
  fireEvent.click(screen.getByRole('button', { name: '탈퇴하기' }))
  await screen.findByText('정말 탈퇴하시겠습니까?')
  const dialog = screen.getByRole('dialog')
  fireEvent.click(
    [...dialog.querySelectorAll('button')].find(
      (it) => it.textContent === '탈퇴하기',
    ) as HTMLButtonElement,
  )
  await waitFor(() => expect(sentBy(spy, 'DELETE').length).toBeGreaterThan(0))
}

test('확인하면 지금 비밀번호를 DELETE 본문으로 보낸다', async () => {
  const spy = await openLoaded()
  spy.mockResolvedValue(new Response(null, { status: 204 }))

  await confirmWithdrawal(spy)

  const sent = sentBy(spy, 'DELETE')[0]
  expect(sent[0]).toBe('/api/v1/users/me')
  // 되돌릴 수 없으므로 access 토큰만으로 하지 않는다 (4-2-9).
  expect(bodyOf(sent)).toEqual({ password: 'old-pass-1' })
})

test('마지막 관리자는 탈퇴하지 못하고 이유를 본다', async () => {
  const spy = await openLoaded(makeUser('ADMIN'))
  spy.mockResolvedValue(
    json(
      { code: 'AUTH_LAST_ADMIN', message: '활성 관리자가 한 명뿐입니다.' },
      409,
    ),
  )

  await confirmWithdrawal(spy)

  expect(
    await screen.findByText(/활성 관리자가 한 명뿐이라 탈퇴할 수 없습니다/),
  ).toBeDefined()
})

test('탈퇴에서 비밀번호가 틀리면 그 칸에 사유를 붙인다', async () => {
  const spy = await openLoaded()
  spy.mockResolvedValue(
    json(
      {
        code: 'AUTH_WRONG_PASSWORD',
        message: '지금 비밀번호가 올바르지 않습니다.',
      },
      400,
    ),
  )

  await confirmWithdrawal(spy)

  expect(
    await screen.findByText('지금 비밀번호가 올바르지 않습니다.'),
  ).toBeDefined()
  expect(
    screen.getAllByLabelText('지금 비밀번호')[1].getAttribute('aria-invalid'),
  ).toBe('true')
})

test('처리 도중 역할이 바뀌면 다시 시도하라고 알린다', async () => {
  const spy = await openLoaded(makeUser('ADMIN'))
  spy.mockResolvedValue(
    json({ code: 'AUTH_ROLE_CHANGE_CONFLICT', message: '' }, 409),
  )

  await confirmWithdrawal(spy)

  expect(
    await screen.findByText(
      '처리 도중 역할이 바뀌었습니다. 다시 시도해 주세요.',
    ),
  ).toBeDefined()
})
