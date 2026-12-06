/*
 * 메인 화면이 쓰는 공지 목록 (board backend 4-2-3).
 *
 * 게시판 화면(#30)이 생긴 뒤에도 여기 둔다. features/board/api.ts를 가져오면 다른 기능의
 * features/ 안쪽을 가져오지 않는다는 규칙을 어긴다 (frontend/AGENTS.md "폴더 구조").
 * types.ts가 앨범 타입에 대해 내린 것과 같은 선택이다. 쓰는 곳이 더 늘면 그때 lib/로 올린다.
 */
import { request } from '../../lib/api'
import type { RecentNotice } from './types'

/** 메인 화면에 보여 주는 공지 수 (home/USER-STORIES 1절). */
export const RECENT_NOTICE_COUNT = 5

/**
 * 최근 공지.
 *
 * 정렬은 서버가 작성 시각 최신순으로 고정한다. 공개 API라 로그인하지 않아도 받는다.
 */
export async function fetchRecentNotices(): Promise<RecentNotice[]> {
  const params = new URLSearchParams({
    page: '0',
    size: String(RECENT_NOTICE_COUNT),
  })
  const page = await request<{ content: RecentNotice[] }>(
    `/api/v1/notices?${params}`,
  )
  return page.content
}
