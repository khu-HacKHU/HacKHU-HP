/*
 * 인증권한 API 호출 (docs/spec/auth/backend/4-2-INTERACTION-CONTRACT.md 4-2-3~4-2-12).
 *
 * 공통 처리는 src/lib/api.ts의 request가 한다.
 */
import { request } from '../../lib/api'
import {
  clearSession,
  getSession,
  setSession,
  type AuthUser,
} from '../../lib/session'

export type SignupInput = {
  email: string
  password: string
  name: string
}

/** 가입 응답 (4-2-3). 토큰을 주지 않는다. 가입만 하고 로그인시키지 않는다. */
export type SignupResult = {
  id: number
  email: string
  name: string
  role: AuthUser['role']
  createdAt: string
}

type TokenResponse = {
  accessToken: string
  tokenType: string
  expiresIn: number
  user: AuthUser
}

/** 가입한다. 성공하면 승인 대기 회원이 된다. */
export function signup(input: SignupInput): Promise<SignupResult> {
  return request<SignupResult>('/api/v1/auth/signup', {
    method: 'POST',
    body: input,
  })
}

/** 로그인한다. 성공하면 세션을 세운다. 승인 대기 회원도 로그인된다 (4-2-4). */
export async function login(
  email: string,
  password: string,
): Promise<AuthUser> {
  const token = await request<TokenResponse>('/api/v1/auth/login', {
    method: 'POST',
    body: { email, password },
  })
  setSession({ user: token.user, accessToken: token.accessToken })
  return token.user
}

/**
 * 로그아웃한다. 서버가 refresh 쿠키의 세션을 폐기하고 쿠키를 지운다.
 *
 * <p>요청이 실패해도 화면의 세션은 비우지만 **실패를 숨기지 않고 던진다.** 서버가 세션을
 * 폐기하지 못했으면 refresh 쿠키가 그대로 남아, 공용 PC에서 다음 사람이 새로고침만으로
 * 앞사람으로 로그인된다. 부르는 쪽이 다시 시도하도록 안내해야 한다 (A07, CWE-613).
 *
 * <p>쿠키가 없거나 이미 폐기된 세션이어도 서버는 204를 준다 (4-2-6). 그래서 이 실패는
 * "이미 로그아웃됨"이 아니라 서버 오류나 네트워크 문제다.
 */
export async function logout(): Promise<void> {
  try {
    await request<void>('/api/v1/auth/logout', { method: 'POST' })
  } catch (caught) {
    clearSession()
    throw caught
  }
  clearSession()
}

const mePath = '/api/v1/users/me'
export async function changePassword(
  currentPassword: string,
  newPassword: string,
) {
  const token = await request<TokenResponse>(mePath + '/password', {
    method: 'PUT',
    body: { currentPassword, newPassword },
  })
  // 응답을 기다리는 동안 로그아웃했거나 다른 계정으로 전환했다면 덮어쓰지 않는다.
  if (getSession()?.user.id === token.user.id)
    setSession({ user: token.user, accessToken: token.accessToken })
  return token.user
}

/** 회원 목록의 한 줄 (4-2-10). 승인, 역할 변경 응답도 같은 형식이다. */
export type AdminUser = {
  id: number
  email: string
  name: string
  role: AuthUser['role']
  createdAt: string
  /** 승인된 적이 없으면 null. */
  approvedAt: string | null
}

/** 쪽 나눈 회원 목록 (docs/conventions/api.md 4절). */
export type AdminUserPage = {
  content: AdminUser[]
  page: number
  size: number
  totalElements: number
  totalPages: number
}

/**
 * 회원 목록을 받는다 (4-2-10). 운영진 이상이다. 탈퇴한 계정은 나오지 않는다.
 *
 * <p>`size`는 서버 최대값 100으로 보낸다. 화면이 모든 쪽을 이어 받으므로 쪽이 작으면 왕복만
 * 늘어난다. `sort`는 서버 기본값 `createdAt,desc`를 그대로 쓴다.
 */
export function fetchAdminUsers(
  role: AuthUser['role'] | null,
  page: number,
  signal?: AbortSignal,
): Promise<AdminUserPage> {
  const query = new URLSearchParams({ page: String(page), size: '100' })
  if (role !== null) query.set('role', role)
  return request<AdminUserPage>(`/api/v1/admin/users?${query.toString()}`, {
    signal,
  })
}

export type AssignableRole = Exclude<AdminUser['role'], 'PENDING'>
export async function changeUserRole(
  userId: number,
  role: AssignableRole,
): Promise<AdminUser> {
  const updated = await request<AdminUser>(
    `/api/v1/admin/users/${userId}/role`,
    {
      method: 'PUT',
      body: { role },
    },
  )
  const session = getSession()
  if (session?.user.id === userId)
    setSession({ ...session, user: { ...session.user, role: updated.role } })
  return updated
}

export function resetMemberPassword(id: number) {
  return request<{ temporaryPassword: string; expiresAt: string }>(
    '/api/v1/admin/users/' + id + '/temporary-password',
    { method: 'POST' },
  )
}

// 서버 목록을 모두 받은 뒤에만 검색과 전체 선택을 허용한다.
export async function adminDirectory(pending: boolean, signal: AbortSignal) {
  const rows = new Map<number, AdminUser>()
  let page = 0
  while (!signal.aborted) {
    const data = await fetchAdminUsers(pending ? 'PENDING' : null, page, signal)
    for (const u of data.content) rows.set(u.id, u)
    if (++page >= data.totalPages || !data.content.length) break
  }
  return Array.from(rows.values())
}

/** 가입을 승인한다 (4-2-11). 본문이 없다. 역할이 `MEMBER`가 된다. */
export function approveUser(userId: number): Promise<AdminUser> {
  return request<AdminUser>(`/api/v1/admin/users/${userId}/approve`, {
    method: 'POST',
  })
}

/** 가입을 거절한다 (4-2-12). 계정을 지운다. 같은 이메일로 다시 가입할 수 있다. */
export function rejectUser(userId: number): Promise<void> {
  return request<void>(`/api/v1/admin/users/${userId}/reject`, {
    method: 'POST',
  })
}

/** 내 정보 (4-2-7). 로그인 응답의 사용자 정보에 가입일이 붙는다. */
export type MyInfo = AuthUser & { createdAt: string }
export function fetchMyInfo() {
  return request<MyInfo>(mePath)
}

export async function withdraw(password: string) {
  const id = getSession()?.user.id
  await request<void>(mePath, { method: 'DELETE', body: { password } })
  if (getSession()?.user.id === id) clearSession()
}
