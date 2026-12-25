/*
 * 회원 관리 화면의 권한 규칙 (#46, #48).
 *
 * 서버와 같은 규칙으로 둬야 눌러 보고 거부당하는 일이 없다. **다만 이것은 화면 편의일 뿐이고
 * 권한 검사는 서버가 한다** (frontend/AGENTS.md "코드 규칙"). 여기를 고쳐도 권한은 열리지 않는다.
 *
 * 역할 계층은 `ADMIN > STAFF > MEMBER > PENDING`이다. 그래서 운영진 권한에는 관리자가
 * 포함된다 (SecurityConfig의 RoleHierarchy).
 */
import type { AuthUser } from '../../lib/session'

/** 승인 대기 회원 목록, 가입 승인, 가입 거절은 운영진 이상이다 (4-2-10~12). */
export function canManageSignups(user: AuthUser | null): boolean {
  return user !== null && (user.role === 'STAFF' || user.role === 'ADMIN')
}

/** 역할 변경은 관리자만 한다 (4-2-13). */
export function canChangeRole(user: AuthUser | null): boolean {
  return user !== null && user.role === 'ADMIN'
}

export function canResetPassword(
  actor: AuthUser,
  target: Pick<AuthUser, 'id' | 'role'>,
): boolean {
  if (actor.id === target.id) return false
  return (
    actor.role === 'ADMIN' ||
    (actor.role === 'STAFF' &&
      (target.role === 'PENDING' || target.role === 'MEMBER'))
  )
}
