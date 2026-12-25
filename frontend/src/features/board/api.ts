/*
 * 게시판 API 호출 (frontend/AGENTS.md "API 호출").
 *
 * 공통 처리(토큰 헤더, 401 뒤 갱신, 오류 변환)는 lib/api.ts의 request가 한다. 여기서 fetch를
 * 직접 부르지 않는다.
 *
 * 공지는 공개 API라 로그인하지 않아도 받는다 (board backend 4-2-3, 4-2-4).
 */
import { request } from '../../lib/api'
import type { Notice, NoticePage, NoticeWrite } from './types'

/**
 * 공지 목록. 최신순 정렬은 서버가 고정해 걸고 프론트엔드는 보내지 않는다 (4-2-3).
 *
 * 목록 화면은 `size`를 보내지 않는다. 한 페이지 20개는 서버의 기본값이다 (4-2-3).
 */
export function fetchNotices(page: number): Promise<NoticePage> {
  const params = new URLSearchParams({ page: String(page) })
  return request<NoticePage>(`/api/v1/notices?${params}`)
}

/** 공지 하나. 없으면 404 `POST_NOT_FOUND`로 실패한다 (4-2-4). */
export function fetchNotice(noticeId: number): Promise<Notice> {
  return request<Notice>(`/api/v1/notices/${noticeId}`)
}

/**
 * 공지를 쓴다. 운영진만 된다 (4-2-5).
 *
 * 작성자는 서버가 토큰의 사용자로 정한다. 본문으로 보내지 않는다 (5-1-3, CWE-915).
 */
export function createNotice(body: NoticeWrite): Promise<Notice> {
  return request<Notice>('/api/v1/notices', { method: 'POST', body })
}

/** 공지를 고친다. 바꾸지 않는 값도 원래 값을 그대로 보낸다 (4-2-6). */
export function updateNotice(
  noticeId: number,
  body: NoticeWrite,
): Promise<Notice> {
  return request<Notice>(`/api/v1/notices/${noticeId}`, {
    method: 'PUT',
    body,
  })
}

/** 공지를 지운다. 응답은 204이고 본문이 없다 (4-2-7). 복구할 수 없다. */
export function deleteNotice(noticeId: number): Promise<void> {
  return request<void>(`/api/v1/notices/${noticeId}`, { method: 'DELETE' })
}
