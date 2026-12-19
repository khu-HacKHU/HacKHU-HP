import { request } from '../../lib/api'
import {
  clearSession,
  getSession,
  setSession,
  type AuthUser,
  type Session,
} from '../../lib/session'
export type MyInfo = AuthUser & { createdAt: string }
const mePath = '/api/v1/users/me'
export function fetchMyInfo() {
  return request<MyInfo>(mePath)
}

export async function changePassword(
  currentPassword: string,
  newPassword: string,
) {
  const token = await request<Session>(mePath + '/password', {
    method: 'PUT',
    body: { currentPassword, newPassword },
  })
  // 응답을 기다리는 동안 로그아웃했거나 다른 계정으로 전환했다면 덮어쓰지 않는다.
  if (getSession()?.user.id === token.user.id)
    setSession({ user: token.user, accessToken: token.accessToken })
  return token.user
}

export async function withdraw(password: string) {
  const id = getSession()?.user.id
  await request<void>(mePath, { method: 'DELETE', body: { password } })
  if (getSession()?.user.id === id) clearSession()
}
