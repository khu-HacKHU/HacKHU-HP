/*
 * 테스트에서 쓰는 로그인한 사용자.
 *
 * WithAuth(testAuth.tsx)와 따로 둔다. 컴포넌트와 함수를 한 파일에서 내보내면 Fast refresh가
 * 꺼진다 (oxlint react/only-export-components). lib/authContext.ts가 같은 이유로 나뉘어 있다.
 */
import type { AuthUser } from '../../lib/session'

export function makeUser(role: AuthUser['role'], id = 7): AuthUser {
  return {
    id,
    email: 'staff@example.com',
    name: '운영진',
    role,
    mustChangePassword: false,
  }
}
