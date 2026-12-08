/*
 * 인증권한 API 호출 (docs/spec/auth/backend/4-2-INTERACTION-CONTRACT.md 4-2-3~4-2-9).
 *
 * 공통 처리는 src/lib/api.ts의 request가 한다.
 */
import { request } from '../../lib/api'
import { clearSession, setSession, type AuthUser } from '../../lib/session'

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

/** 내 정보 (4-2-7). 로그인 응답의 사용자에 `createdAt`이 더 붙는다. */
export type MyInfo = {
  id: number
  email: string
  name: string
  role: AuthUser['role']
  mustChangePassword: boolean
  createdAt: string
}

/** 내 정보를 받는다. 대상은 토큰의 사용자다. 경로나 본문으로 보내지 않는다 (CWE-639). */
export function fetchMyInfo(): Promise<MyInfo> {
  return request<MyInfo>('/api/v1/users/me')
}

/**
 * 비밀번호를 바꾼다 (4-2-8).
 *
 * <p>성공하면 서버가 이 기기를 포함한 **모든** 로그인 세션을 폐기하고, 이 기기에만 새 세션을
 * 준다. 응답은 로그인 응답과 같다. **그래서 받은 토큰으로 세션을 갈아 끼워야 한다.** 안 하면
 * 들고 있던 access 토큰이 발급 시각과 무관하게 전부 거부되어 다음 요청부터 401이다.
 */
export async function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<AuthUser> {
  const token = await request<TokenResponse>('/api/v1/users/me/password', {
    method: 'PUT',
    body: { currentPassword, newPassword },
  })
  setSession({ user: token.user, accessToken: token.accessToken })
  return token.user
}

/**
 * 탈퇴한다 (4-2-9).
 *
 * <p>되돌릴 수 없으므로 access 토큰만으로 하지 않고 지금 비밀번호를 본문으로 다시 확인한다.
 * `DELETE`에 본문을 싣는 것은 계약에 적혀 있다 (4-2-9).
 *
 * <p>성공하면 서버가 쿠키를 지운다. 화면의 세션도 같이 비운다. 안 비우면 없는 계정의 사용자가
 * 헤더에 남는다.
 */
export async function withdraw(password: string): Promise<void> {
  await request<void>('/api/v1/users/me', {
    method: 'DELETE',
    body: { password },
  })
  clearSession()
}
