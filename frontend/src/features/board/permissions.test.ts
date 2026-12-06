import { expect, test } from 'vitest'
import type { AuthUser } from '../../lib/session'
import { canEditNotice, canWriteNotice } from './permissions'

function user(role: AuthUser['role'], id = 7): AuthUser {
  return {
    id,
    email: 'user@example.com',
    name: '사용자',
    role,
    mustChangePassword: false,
  }
}

test('운영진과 관리자는 공지를 쓸 수 있다', () => {
  expect(canWriteNotice(user('STAFF'))).toBe(true)
  expect(canWriteNotice(user('ADMIN'))).toBe(true)
})

test('동아리원과 승인 대기 회원, 방문자는 공지를 쓸 수 없다', () => {
  expect(canWriteNotice(user('MEMBER'))).toBe(false)
  expect(canWriteNotice(user('PENDING'))).toBe(false)
  expect(canWriteNotice(null)).toBe(false)
})

test('운영진은 자기가 쓴 공지를 고칠 수 있다', () => {
  expect(canEditNotice(user('STAFF', 7), 7)).toBe(true)
})

test('운영진은 남이 쓴 공지를 고칠 수 없다', () => {
  expect(canEditNotice(user('STAFF', 7), 9)).toBe(false)
})

test('관리자는 남이 쓴 공지도 고칠 수 있다', () => {
  expect(canEditNotice(user('ADMIN', 7), 9)).toBe(true)
})

test('운영진에서 내려간 사람은 자기가 쓴 공지도 고칠 수 없다', () => {
  // 운영진 검사가 먼저다 (board DECISIONS B4). 서버도 @PreAuthorize에서 같게 막는다.
  expect(canEditNotice(user('MEMBER', 7), 7)).toBe(false)
})

test('로그인하지 않으면 고칠 수 없다', () => {
  expect(canEditNotice(null, 7)).toBe(false)
})
