import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { RoleBadge } from './RoleBadge'
import { ROLE_LABEL } from './roleLabel'

test('역할마다 한국어 이름을 보여 준다', () => {
  render(
    <>
      <RoleBadge role="PENDING" />
      <RoleBadge role="MEMBER" />
      <RoleBadge role="STAFF" />
      <RoleBadge role="ADMIN" />
    </>,
  )

  expect(screen.getByText('승인 대기')).toBeDefined()
  expect(screen.getByText('동아리원')).toBeDefined()
  expect(screen.getByText('운영진')).toBeDefined()
  expect(screen.getByText('관리자')).toBeDefined()
})

test('역할마다 다른 클래스를 붙인다', () => {
  render(
    <>
      <RoleBadge role="STAFF" />
      <RoleBadge role="ADMIN" />
    </>,
  )

  // 관리자는 운영진과 다르게 채운다. 역할 변경을 부탁할 사람을 알아볼 수 있게 한다 (6-4).
  const staff = screen.getByText('운영진').className
  const admin = screen.getByText('관리자').className
  expect(staff).not.toBe(admin)
})

test('역할 이름에 빠진 역할이 없다', () => {
  // AuthUser['role']에 역할을 더하면 여기가 먼저 깨진다. 화면에 undefined가 나가지 않게 한다.
  expect(Object.keys(ROLE_LABEL).sort()).toEqual([
    'ADMIN',
    'MEMBER',
    'PENDING',
    'STAFF',
  ])
})
