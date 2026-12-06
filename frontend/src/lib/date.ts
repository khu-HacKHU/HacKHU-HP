/*
 * 화면에 날짜를 적는 방법.
 *
 * 메인 화면과 게시판이 같이 쓰므로 lib/에 둔다 (frontend/AGENTS.md "폴더 구조").
 * 서버는 시각을 UTC로 주고(backend/AGENTS.md "시각 컬럼") 여기서 보는 사람의 시간대로 적는다.
 */

/** `2026-11-05`. 읽을 수 없는 값이면 빈 문자열이다. */
export function toDateText(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}
