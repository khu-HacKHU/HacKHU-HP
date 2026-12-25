/*
 * 역할의 한국어 이름 (PRODUCT.md 역할).
 *
 * 헤더, 내 정보, 회원 관리가 같이 쓴다. RoleBadge.tsx와 따로 둔다. 컴포넌트와 상수를 한
 * 파일에서 내보내면 Fast refresh가 꺼진다 (oxlint react/only-export-components).
 */
import type { AuthUser } from '../lib/session'

export const ROLE_LABEL: Record<AuthUser['role'], string> = {
  PENDING: '승인 대기',
  MEMBER: '동아리원',
  STAFF: '운영진',
  ADMIN: '관리자',
}
