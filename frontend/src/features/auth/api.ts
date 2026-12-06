/*
 * 인증권한 API 호출 (docs/spec/auth/backend/4-2-INTERACTION-CONTRACT.md 4-2-3~4-2-13).
 *
 * 공통 처리는 src/lib/api.ts의 request가 한다.
 */
import { refreshSession, request } from '../../lib/api'
import {
  clearSession,
  replaceSession,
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
 * <p>`size`와 `sort`는 보내지 않는다. 서버 기본값이 20개, `createdAt,desc`이고 화면이 그대로
 * 쓴다. 보내면 기본값이 두 군데가 되어 한쪽만 바뀐다.
 */
export function fetchAdminUsers(
  role: AuthUser['role'] | null,
  page: number,
): Promise<AdminUserPage> {
  const query = new URLSearchParams({ page: String(page) })
  if (role !== null) query.set('role', role)
  return request<AdminUserPage>(`/api/v1/admin/users?${query.toString()}`)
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

/** 역할 변경으로 줄 수 있는 역할 (4-2-13). `PENDING`으로는 바꿀 수 없다. */
export type AssignableRole = 'MEMBER' | 'STAFF' | 'ADMIN'

/**
 * 역할을 바꾼다 (4-2-13). 관리자만 한다.
 *
 * <p>지금과 같은 역할로 바꾸면 아무것도 바꾸지 않고 성공을 준다. 그래서 화면이 "같은 역할인지"를
 * 먼저 따질 필요는 없지만, 쓸데없는 요청을 줄이려고 화면에서도 막는다.
 */
export function changeUserRole(
  userId: number,
  role: AssignableRole,
): Promise<AdminUser> {
  return request<AdminUser>(`/api/v1/admin/users/${userId}/role`, {
    method: 'PUT',
    body: { role },
  })
}

/**
 * 세션을 서버 기준으로 다시 맞춘다.
 *
 * <p>역할은 요청마다 DB에서 읽으므로 **내 역할을 바꾸면 다음 요청부터 바로 반영된다**
 * (`UserRoleService`). 화면의 세션은 로그인할 때 받은 역할을 들고 있어서, 내 역할을 내린 뒤에도
 * 관리자용 버튼이 남고 누르면 403이 된다. 그래서 바꾼 뒤 refresh로 새 역할을 받아 온다.
 *
 * @return 맞춘 사용자. 쿠키가 없거나 서버가 실패하면 null (세션은 건드리지 않는다)
 */
export async function resyncSession(): Promise<AuthUser | null> {
  const result = await refreshSession()
  if (result.status !== 'ok') return null
  replaceSession(result.token.user, result.token.accessToken)
  return result.token.user
}
