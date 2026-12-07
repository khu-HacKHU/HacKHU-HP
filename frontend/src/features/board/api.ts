/*
 * 게시판 API 호출 (frontend/AGENTS.md "API 호출").
 *
 * 공통 처리(토큰 헤더, 401 뒤 갱신, 오류 변환)는 lib/api.ts의 request가 한다. 여기서 fetch를
 * 직접 부르지 않는다.
 *
 * 공지는 공개 API라 로그인하지 않아도 받는다 (board backend 4-2-3, 4-2-4).
 */
import { request } from '../../lib/api'
import type { Notice, NoticePage } from './types'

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
