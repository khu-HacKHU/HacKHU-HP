import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, test, vi } from 'vitest'
import { AuthContext } from '../../lib/authContext'
import { clearSession, setSession, type AuthUser } from '../../lib/session'
import { ApprovalsPage } from './ApprovalsPage'

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

/**
 * 호출할 때마다 응답을 새로 만든다.
 *
 * <p>`Response`의 본문은 한 번만 읽을 수 있다. `mockResolvedValue`로 같은 객체를 돌려주면
 * 두 번째 요청이 "body already read"로 깨진다. 이 화면은 승인·거절 뒤에 목록을 다시 받으므로
 * 한 테스트에서 같은 응답을 두 번 쓴다.
 */
function always(body: unknown, status = 200) {
  return () => Promise.resolve(json(body, status))
}

function makeUser(role: AuthUser['role'] = 'STAFF', id = 1): AuthUser {
  return {
    id,
    email: 'staff@example.com',
    name: '운영진',
    role,
    mustChangePassword: false,
  }
}

function pending(id: number, name: string) {
  return {
    id,
    email: `user${id}@example.com`,
    name,
    role: 'PENDING',
    createdAt: '2026-11-05T09:30:00Z',
    approvedAt: null,
  }
}

function pageOf(content: unknown[], totalPages = 1, page = 0) {
  return {
    content,
    page,
    size: 20,
    totalElements: content.length,
    totalPages,
  }
}

function renderPage(
  user: AuthUser | null,
  {
    restoring = false,
    members = false,
    path = members ? '/admin/members' : '/admin/approvals',
  }: { restoring?: boolean; members?: boolean; path?: string } = {},
) {
  if (user !== null) setSession({ user, accessToken: 'token-1' })
  return render(
    <AuthContext.Provider
      value={{
        session: user === null ? null : { user, accessToken: 'token-1' },
        restoring,
      }}
    >
      <MemoryRouter initialEntries={[path]}>
        <ApprovalsPage />
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

/** 그 메서드로 보낸 요청들. */
function sentBy(spy: ReturnType<typeof vi.fn>, method: string) {
  return spy.mock.calls.filter(
    (call) => ((call[1] as { method?: string })?.method ?? 'GET') === method,
  )
}

/** 확인 창 안의 버튼. 창 밖의 버튼과 이름이 같아 창 안에서 찾는다. */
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

// ---------------- 권한 (USER-STORIES 3절) ----------------

test('운영진은 승인 대기 회원 목록을 받는다', async () => {
  const spy = vi
    .fn()
    .mockImplementation(always(pageOf([pending(17, '홍길동')])))
  vi.stubGlobal('fetch', spy)
  renderPage(makeUser('STAFF'))

  expect(await screen.findByText('홍길동', { selector: '.name' })).toBeDefined()
  expect(
    screen.getByText('user17@example.com', { selector: '.email' }),
  ).toBeDefined()
  expect(screen.getByText('2026. 11. 05')).toBeDefined()
  // 역할 PENDING만 받는다. 전체를 받아 화면에서 걸러 내지 않는다.
  expect(String(spy.mock.calls[0][0])).toContain('role=PENDING')
})

test('관리자도 볼 수 있다', async () => {
  // 역할 계층이 ADMIN > STAFF라 운영진 권한에 관리자가 포함된다.
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation(always(pageOf([pending(17, '홍길동')]))),
  )
  renderPage(makeUser('ADMIN'))

  expect(await screen.findByText('홍길동', { selector: '.name' })).toBeDefined()
})

test('동아리원은 목록을 볼 수 없고 요청도 가지 않는다', async () => {
  const spy = vi.fn().mockImplementation(always(pageOf([])))
  vi.stubGlobal('fetch', spy)
  renderPage(makeUser('MEMBER'))

  expect(
    await screen.findByText(/운영진만 볼 수 있는 화면입니다/),
  ).toBeDefined()
  expect(spy).not.toHaveBeenCalled()
})

test('로그인하지 않았으면 로그인 링크를 준다', async () => {
  const spy = vi.fn().mockImplementation(always(pageOf([])))
  vi.stubGlobal('fetch', spy)
  renderPage(null)

  expect(
    await screen.findByRole('link', { name: '로그인하러 가기' }),
  ).toBeDefined()
  expect(spy).not.toHaveBeenCalled()
})

test('로그인 상태를 되살리는 중에는 권한 안내를 띄우지 않는다', () => {
  const spy = vi.fn().mockImplementation(always(pageOf([])))
  vi.stubGlobal('fetch', spy)
  renderPage(null, { restoring: true })

  // 복구가 끝나기 전에 띄우면 운영진에게도 잠깐 보인다.
  expect(screen.queryByText(/운영진만 볼 수 있는/)).toBeNull()
  expect(spy).not.toHaveBeenCalled()
})

// ---------------- 목록 (4-2-10) ----------------

test('승인 대기 회원이 없으면 없다고 알린다', async () => {
  vi.stubGlobal('fetch', vi.fn().mockImplementation(always(pageOf([]))))
  renderPage(makeUser())

  expect(
    await screen.findByText('승인 대기 중인 회원이 없습니다.'),
  ).toBeDefined()
})

test('목록을 받지 못하면 다시 시도를 준다', async () => {
  const spy = vi.fn().mockImplementation(always({}, 500))
  vi.stubGlobal('fetch', spy)
  renderPage(makeUser())

  expect(await screen.findByText(/목록을 불러오지 못했습니다/)).toBeDefined()
  spy.mockImplementation(always(pageOf([pending(17, '홍길동')])))
  fireEvent.click(screen.getByRole('button', { name: '다시 시도' }))

  expect(await screen.findByText('홍길동', { selector: '.name' })).toBeDefined()
})

test('쪽이 하나면 페이지 번호를 그리지 않는다', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation(always(pageOf([pending(17, '홍길동')], 1))),
  )
  renderPage(makeUser())
  await screen.findByText('홍길동', { selector: '.name' })

  expect(screen.queryByRole('navigation', { name: '페이지' })).toBeNull()
})

test('다음 쪽으로 가면 그 쪽을 받는다', async () => {
  const spy = vi
    .fn()
    .mockImplementationOnce(
      always(
        pageOf(
          Array.from({ length: 8 }, (_, i) =>
            pending(17 + i, i ? '회원' + i : '홍길동'),
          ),
          2,
        ),
      ),
    )
    .mockImplementationOnce(always(pageOf([pending(28, '둘째쪽')], 2, 1)))
  vi.stubGlobal('fetch', spy)
  renderPage(makeUser())
  await screen.findByText('홍길동', { selector: '.name' })

  fireEvent.click(screen.getByRole('button', { name: '2' }))

  expect(await screen.findByText('둘째쪽', { selector: '.name' })).toBeDefined()
  // 화면은 1쪽부터 세고 서버는 0쪽부터 센다 (API 규약 4절).
  await waitFor(() =>
    expect(String(spy.mock.calls.at(-1)?.[0])).toContain('page=1'),
  )
})

// ---------------- 승인 (4-2-11) ----------------

async function openList(content = [pending(17, '홍길동')], totalPages = 1) {
  const spy = vi.fn().mockImplementation(always(pageOf(content, totalPages)))
  vi.stubGlobal('fetch', spy)
  renderPage(makeUser())
  await screen.findByText(content[0].email, { selector: '.email' })
  spy.mockClear()
  return spy
}

test('승인은 확인 없이 바로 보내고 결과를 알린다', async () => {
  const spy = await openList()
  spy.mockImplementationOnce(
    always({ ...pending(17, '홍길동'), role: 'MEMBER' }),
  )
  spy.mockImplementation(always(pageOf([])))

  fireEvent.click(screen.getByRole('button', { name: '가입 승인' }))

  await waitFor(() => expect(sentBy(spy, 'POST')).toHaveLength(1))
  expect(sentBy(spy, 'POST')[0][0]).toBe('/api/v1/admin/users/17/approve')
  expect(
    await screen.findByText('홍길동 님을 동아리원으로 승인했습니다.'),
  ).toBeDefined()
})

test('승인한 뒤 목록을 다시 받는다', async () => {
  const spy = await openList()
  spy.mockImplementationOnce(
    always({ ...pending(17, '홍길동'), role: 'MEMBER' }),
  )
  spy.mockImplementation(always(pageOf([])))

  fireEvent.click(screen.getByRole('button', { name: '가입 승인' }))

  // 다시 받지 않으면 승인한 사람이 목록에 남아 또 승인을 누를 수 있다.
  expect(
    await screen.findByText('승인 대기 중인 회원이 없습니다.'),
  ).toBeDefined()
})

test('이미 처리된 회원이면 이유를 알리고 목록을 다시 받는다', async () => {
  const spy = await openList()
  spy.mockImplementationOnce(
    always({ code: 'AUTH_USER_NOT_PENDING', message: '' }, 409),
  )
  spy.mockImplementation(always(pageOf([])))

  fireEvent.click(screen.getByRole('button', { name: '가입 승인' }))

  expect(await screen.findByText(/이미 처리된 회원입니다/)).toBeDefined()
  expect(
    await screen.findByText('승인 대기 중인 회원이 없습니다.'),
  ).toBeDefined()
})

test('탈퇴했거나 없는 회원이면 찾을 수 없다고 알린다', async () => {
  const spy = await openList()
  spy.mockImplementationOnce(
    always({ code: 'AUTH_USER_NOT_FOUND', message: '' }, 404),
  )
  spy.mockImplementation(always(pageOf([])))

  fireEvent.click(screen.getByRole('button', { name: '가입 승인' }))

  expect(await screen.findByText(/그 회원을 찾을 수 없습니다/)).toBeDefined()
})

// ---------------- 거절 (4-2-12) ----------------

test('거절은 확인 창을 먼저 띄우고 요청을 보내지 않는다', async () => {
  const spy = await openList()
  fireEvent.click(screen.getByRole('button', { name: '거절' }))

  expect(await screen.findByText('가입을 거절하시겠습니까?')).toBeDefined()
  // 계정을 지우는 일이다. 띄우기만 해서 지워지면 안 된다 (6-1).
  expect(sentBy(spy, 'POST')).toHaveLength(0)
})

test('확인 창에 누구를 거절하는지 적는다', async () => {
  await openList()
  fireEvent.click(screen.getByRole('button', { name: '거절' }))

  // 여러 줄이 있는 목록에서 엉뚱한 사람을 지우지 않게 이름을 보여 준다.
  expect(await screen.findByText(/홍길동 님의 계정이 지워집니다/)).toBeDefined()
})

test('확인 창에서 그만두면 요청을 보내지 않는다', async () => {
  const spy = await openList()
  fireEvent.click(screen.getByRole('button', { name: '거절' }))
  await screen.findByText('가입을 거절하시겠습니까?')
  fireEvent.click(inDialog('그만두기'))

  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(sentBy(spy, 'POST')).toHaveLength(0)
})

test('확인하면 거절을 보내고 목록을 다시 받는다', async () => {
  const spy = await openList()
  spy.mockImplementationOnce(() =>
    Promise.resolve(new Response(null, { status: 204 })),
  )
  spy.mockImplementation(always(pageOf([])))

  fireEvent.click(screen.getByRole('button', { name: '거절' }))
  await screen.findByText('가입을 거절하시겠습니까?')
  fireEvent.click(inDialog('거절하기'))

  await waitFor(() => expect(sentBy(spy, 'POST')).toHaveLength(1))
  expect(sentBy(spy, 'POST')[0][0]).toBe('/api/v1/admin/users/17/reject')
  expect(
    await screen.findByText('홍길동 님의 가입을 거절했습니다.'),
  ).toBeDefined()
})

test('처리 중에는 모든 줄의 버튼을 잠근다', async () => {
  const spy = await openList([pending(17, '홍길동'), pending(18, '김철수')])
  // 끝나지 않는 요청으로 처리 중 상태를 붙잡는다.
  spy.mockReturnValueOnce(new Promise(() => {}))

  fireEvent.click(screen.getAllByRole('button', { name: '가입 승인' })[0])

  // 두 번 누르면 두 번 보낸다. 다른 줄도 같이 잠가 목록이 바뀌는 중에 못 누르게 한다.
  await waitFor(() => {
    const buttons = screen.getAllByRole('button', {
      name: '가입 승인',
    }) as HTMLButtonElement[]
    expect(buttons.every((it) => it.disabled)).toBe(true)
  })
  expect(
    (
      screen.getAllByRole('button', { name: '거절' }) as HTMLButtonElement[]
    ).every((it) => it.disabled),
  ).toBe(true)
})

test('검색에 가려진 선택도 검토하고 선택한 순서로만 일괄 승인한다', async () => {
  const spy = await openList([
    pending(17, '김수빈'),
    pending(18, '김수빈'),
    pending(19, '한지우'),
  ])
  fireEvent.click(screen.getByRole('button', { name: '일괄 승인' }))
  for (const id of [19, 17])
    fireEvent.click(
      screen.getByText('user' + id + '@example.com', { selector: '.email' }),
    )
  fireEvent.change(screen.getByRole('searchbox'), {
    target: { value: '김수빈' },
  })
  fireEvent.click(screen.getByText(/2명 승인 검토.*1명 포함/))
  expect(screen.getByRole('dialog').textContent).toContain('user19@example.com')
  expect(sentBy(spy, 'POST')).toHaveLength(0)
  spy
    .mockImplementationOnce(
      always({ ...pending(19, '한지우'), role: 'MEMBER' }),
    )
    .mockImplementationOnce(always({ code: 'AUTH_USER_NOT_PENDING' }, 409))
    .mockImplementation(always(pageOf([pending(18, '김수빈')])))
  fireEvent.click(inDialog('2명 가입 승인'))
  expect(await screen.findByText(/1명 승인 · 1명 처리 미확인/)).toBeDefined()
  expect(sentBy(spy, 'POST').map((c) => c[0])).toEqual([
    '/api/v1/admin/users/19/approve',
    '/api/v1/admin/users/17/approve',
  ])
})
test('담아 둔 선택은 Escape로 지우지 않는다', async () => {
  await openList([pending(17, '송지우'), pending(18, '김수빈')])
  fireEvent.click(screen.getByRole('button', { name: '일괄 승인' }))
  fireEvent.click(
    screen.getByText('user17@example.com', { selector: '.email' }),
  )
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(screen.getByText('1명 승인 검토')).toBeDefined()
})
test('주소 끝에 슬래시가 붙어도 회원 관리 탭을 연다', async () => {
  const spy = vi
    .fn()
    .mockImplementation(always(pageOf([pending(17, '홍길동')])))
  vi.stubGlobal('fetch', spy)
  renderPage(makeUser(), { path: '/admin/members/' })
  await waitFor(() => expect(spy).toHaveBeenCalled())
  expect(String(spy.mock.calls[0][0])).not.toContain('role=PENDING')
  expect(
    document.querySelector('#directory')?.getAttribute('aria-current'),
  ).toBe('page')
})
test('일괄 승인 도중 서버 오류가 나면 나머지를 멈추고 재조회한다', async () => {
  const list = [pending(17, '송지우'), pending(18, '김수빈')]
  const spy = await openList(list)
  fireEvent.click(screen.getByRole('button', { name: '일괄 승인' }))
  fireEvent.click(screen.getByRole('checkbox'))
  fireEvent.click(screen.getByText('2명 승인 검토'))
  spy.mockImplementationOnce(always({}, 500))
  fireEvent.click(inDialog('2명 가입 승인'))
  expect(await screen.findByText(/1명 미시도/)).toBeDefined()
  expect(sentBy(spy, 'POST')).toHaveLength(1)
  await waitFor(() => expect(sentBy(spy, 'GET')).toHaveLength(1))
})

test.each(['STAFF', 'ADMIN'] as const)(
  '%s는 가입 승인 없이 대기 회원에게 임시 비밀번호를 발급한다',
  async (role) => {
    const spy = vi
      .fn()
      .mockImplementation(always(pageOf([pending(17, '홍길동')])))
    vi.stubGlobal('fetch', spy)
    renderPage(makeUser(role))
    fireEvent.click(
      await screen.findByRole('button', { name: '비밀번호 초기화' }),
    )
    expect(sentBy(spy, 'POST')).toHaveLength(0)
    const temporaryPassword = crypto.randomUUID()
    spy.mockImplementationOnce(always({ temporaryPassword }))
    fireEvent.click(inDialog('발급하기'))
    await screen.findByText(temporaryPassword)
    expect(sentBy(spy, 'POST').map(([url]) => url)).toEqual([
      '/api/v1/admin/users/17/temporary-password',
    ])
    fireEvent.click(inDialog('닫기'))
    expect(screen.queryByText(temporaryPassword)).toBeNull()
    expect(screen.getByRole('button', { name: '가입 승인' })).toBeDefined()
  },
)

function directory(role: 'STAFF' | 'ADMIN', target = 'MEMBER') {
  const spy = vi.fn().mockImplementation(
    always(
      pageOf([
        {
          ...pending(2, '회원'),
          role: target,
          approvedAt: '2026-11-05T09:30:00Z',
        },
      ]),
    ),
  )
  vi.stubGlobal('fetch', spy)
  renderPage(makeUser(role), { members: true })
  return spy
}
test('운영진은 회원 목록만 보고 역할은 변경할 수 없다', async () => {
  directory('STAFF')
  await screen.findAllByText('user2@example.com')
  expect(document.querySelector('#role')).toBeNull()
})
test('변경 전과 같은 역할은 저장할 수 없고 관리자가 선택한 역할만 전송한다', async () => {
  const spy = directory('ADMIN')
  fireEvent.click(await screen.findByRole('button', { name: /역할 변경/ }))
  const submit = document.querySelector<HTMLButtonElement>('#confirm')!
  expect(submit.disabled).toBe(true)
  fireEvent.click(screen.getByRole('radio', { name: /운영진/ }))
  spy.mockImplementationOnce(always({ ...pending(2, '회원'), role: 'STAFF' }))
  fireEvent.click(submit)
  await waitFor(() => expect(sentBy(spy, 'PUT')).toHaveLength(1))
  const [url, init] = sentBy(spy, 'PUT')[0]
  expect(url).toBe('/api/v1/admin/users/2/role')
  expect(JSON.parse(init.body)).toEqual({ role: 'STAFF' })
  await waitFor(() => expect(sentBy(spy, 'GET').length).toBeGreaterThan(1))
})
test('마지막 관리자는 다른 역할로 내릴 수 없다', async () => {
  const spy = directory('ADMIN', 'ADMIN')
  fireEvent.click(await screen.findByRole('button', { name: /역할 변경/ }))
  fireEvent.click(screen.getByRole('radio', { name: /운영진/ }))
  expect(document.querySelector<HTMLButtonElement>('#confirm')!.disabled).toBe(
    true,
  )
  expect(sentBy(spy, 'PUT')).toHaveLength(0)
})
