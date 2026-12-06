/*
 * 역할 배지 (UI 디자인 시스템 6-4).
 *
 * 헤더가 먼저 쓰고 있었는데 내 정보(#50)와 회원 관리(#48)가 같은 배지를 쓴다. CSS Modules는
 * 클래스 이름을 해시로 바꾸므로 헤더의 것을 다른 화면에서 쓸 수 없다. 그래서 공용으로 올린다
 * (frontend/AGENTS.md "폴더 구조", 디자인 시스템 6절).
 */
import type { AuthUser } from '../lib/session'
import s from './RoleBadge.module.css'
import { ROLE_LABEL } from './roleLabel'

const ROLE_CLASS: Record<AuthUser['role'], string> = {
  PENDING: s.pending,
  MEMBER: s.member,
  STAFF: s.staff,
  // 관리자는 채워서 운영진과 다르게 보인다. 역할 변경을 부탁할 사람을 알아볼 수 있게 한다 (6-4).
  ADMIN: s.admin,
}

export function RoleBadge({ role }: { role: AuthUser['role'] }) {
  return (
    <span className={`${s.badge} ${ROLE_CLASS[role]}`}>{ROLE_LABEL[role]}</span>
  )
}
