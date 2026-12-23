import { expect, test } from 'vitest'
import { category, palette } from './poster'

test.each([
  ['대학 연합 CTF 팀 모집', '대회'],
  ['CTF 라이트업 합평회', '세미나'],
  ['포너블 스터디', '모집'],
  ['동아리방 장비 반납', '운영'],
])('%s 표지를 제목으로 고른다', (title, expected) => {
  expect(category(title)).toBe(expected)
})

test('같은 공지는 표시 순서와 관계없이 같은 색을 쓴다', () => {
  const post = { id: 27, title: '장비 반납', createdAt: '2026-12-15' }
  const original = palette(post)
  palette({ ...post, id: 24 })
  expect(palette({ ...post })).toBe(original)
})
