# 회원 게시판 활동

기본 경로는 `/api/v1/member-boards`이며 `{section}`은 `FREE` 또는 `ARCHIVE`다. 모든 요청에 동아리원 이상 권한이 필요하다. 게시물 작성·수정·삭제와 첨부파일 전송은 기존 자유·자료게시판 API를 사용한다.

| 메서드와 경로 | 동작 |
|---|---|
| GET /{section} | 최신순 20개씩, 0부터 시작하는 page, q(최대 100자), mine, saved, category, postId를 지원한다. 제목과 작성자를 검색하며 자유게시판은 본문도 포함한다. |
| PUT /{section}/{id}/marks/{mark}?active=true | SAVE는 개인 저장, LIKE는 자유게시판 좋아요다. false로 해제한다. |
| POST /FREE/polls | post에 글 제목과 내용을 담고 options에 2~5개의 선택지(각 60자 이하)를 담아 글과 함께 등록한다. |
| PUT /FREE/{id}/vote | slot은 1부터 시작한다. 재선택하면 변경되고 null이면 취소된다. 응답에는 선택지별 집계와 본인의 선택 여부만 제공한다. |
| GET /FREE/replies | 최근 답글 3개를 조회한다. |
| GET /FREE/{id}/replies?after=0 | after보다 큰 답글 ID 순으로 최대 50개를 가져온다. 없는 글이나 자유게시판이 아닌 글이면 404다. |
| POST /FREE/{id}/replies | content에 1~500자의 답글을 보낸다. |
| PUT 또는 DELETE /FREE/{id}/replies/{replyId} | 작성자와 관리자가 수정하거나 삭제한다. 수정할 때는 content를 보낸다. 관리자가 남의 답글을 고치거나 지우면 서버 로그에 ID만 남긴다(내용 제외). |

자료 분류는 제목에서 세미나·발표·강연, 회고·기록·라이트업·write-up, CTF·대회 순으로 판별해 각각 세미나, 기록, CTF로 표시한다. 나머지는 스터디다. 제목을 바꾸면 분류도 달라질 수 있다.

Flyway V9가 post_mark(개인별 표시), post_choice(선택지), post_vote(글마다 사용자당 한 표), post_reply(답글), post_reply_revision(수정 이력)을 추가한다. 투표는 사용자 ID를 저장한다. 답글 삭제 시 수정 이력도 삭제하며 원글 삭제 시 연결된 활동도 함께 삭제한다.
