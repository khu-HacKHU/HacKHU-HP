import type { AssignableRole } from './api'
export const roles: AssignableRole[] = ['MEMBER', 'STAFF', 'ADMIN']
export const reduced = () =>
  window.matchMedia?.('(prefers-reduced-motion:reduce)').matches ?? false
// 서버가 날짜를 못 주면 화면 전체가 RangeError로 멈추지 않게 빈 칸으로 둔다.
export function dateLabel(iso: string) {
  if (Number.isNaN(Date.parse(iso))) return ''
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(
    new Date(iso),
  )
}
