import type { AssignableRole } from './api'
export const roles: AssignableRole[] = ['MEMBER', 'STAFF', 'ADMIN']
export function dateLabel(iso: string) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(
    new Date(iso),
  )
}
