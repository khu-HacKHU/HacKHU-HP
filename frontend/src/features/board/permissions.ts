/*
 * 공지에서 누가 무엇을 할 수 있는지 (board USER-STORIES 1절, backend 5-1-3).
 *
 * **화면에서 버튼을 숨기는 것은 편의일 뿐이고 권한 검사는 서버가 한다**
 * (frontend/AGENTS.md "코드 규칙"). 여기 규칙이 틀려도 서버가 403으로 막는다. 그래도
 * 서버와 같은 규칙으로 두어야 눌러 보고 거부당하는 일이 없다.
 *
 * 역할은 ADMIN > STAFF > MEMBER > PENDING 순서다 (SecurityConfig.roleHierarchy).
 */
import type { AuthUser } from '../../lib/session'

/** 운영진 이상인지. 공지를 쓰려면 이게 먼저다 (NoticeCommandService의 @PreAuthorize). */
function isStaff(user: AuthUser): boolean {
  return user.role === 'STAFF' || user.role === 'ADMIN'
}

/** 공지를 쓸 수 있는 사람. 운영진이 아닌 동아리원은 쓸 수 없다 (USER-STORIES 2절). */
export function canWriteNotice(user: AuthUser | null): boolean {
  return user !== null && isStaff(user)
}

/**
 * 그 공지를 고치거나 지울 수 있는 사람. 운영진이면서 작성자, 또는 관리자다 (4-2-6).
 *
 * 운영진 검사가 먼저다. 운영진에서 동아리원으로 내려간 사람은 자기가 쓴 공지도 고칠 수 없다
 * (board DECISIONS B4). 관리자는 남의 공지도 고칠 수 있고 그 기록은 서버가 남긴다 (5-1-8).
 */
export function canEditNotice(
  user: AuthUser | null,
  authorId: number,
): boolean {
  if (user === null || !isStaff(user)) return false
  return user.id === authorId || user.role === 'ADMIN'
}
