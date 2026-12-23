/*
 * 게시판 화면이 쓰는 타입 (board backend 4-2-3, 4-2-4).
 *
 * 공지, 자유게시판, 자료게시판은 응답 모양이 같고 경로만 다르다(4-2-8, 4-2-9). 지금은 공지만
 * 쓰므로 이름을 Notice로 둔다. 자유게시판 화면이 생기면 같은 타입을 쓰도록 이름을 넓힌다.
 */

/** 글을 쓴 사람. 공지는 공개라 로그인하지 않은 사람에게도 이름이 보인다 (USER-STORIES 1절, D13). */
export type Author = {
  id: number
  name: string
}

/** 목록의 한 줄. 목록에는 본문이 들어오지 않는다 (4-2-3). */
export type NoticeSummary = {
  id: number
  title: string
  author: Author
  createdAt: string
  updatedAt: string
}

/** 글 하나. 목록의 항목에 본문이 더해진 모양이다 (4-2-4). */
export type Notice = NoticeSummary & {
  content: string
}

/** 글을 쓰거나 고칠 때 보내는 것 (4-2-5, 4-2-6). 작성자는 서버가 토큰에서 정한다. */
export type NoticeWrite = {
  title: string
  content: string
}

/** 제목과 본문의 길이 제한 (4-2-5, backend 2-REQUIREMENTS 2-1). 서버와 같은 값을 둔다. */
export const TITLE_MAX = 100
export const CONTENT_MAX = 10_000

/** 페이지 응답 (docs/conventions/api.md). size는 서버가 실제로 적용한 크기다 (4-2-3). */
export type NoticePage = {
  content: NoticeSummary[]
  page: number
  size: number
  totalElements: number
  totalPages: number
}

/** 수정된 글인지 (4-2-4). 고친 적이 없으면 updatedAt이 createdAt과 같다. */
export function isEdited(notice: NoticeSummary): boolean {
  return (
    new Date(notice.updatedAt).getTime() > new Date(notice.createdAt).getTime()
  )
}
