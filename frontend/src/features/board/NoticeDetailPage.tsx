/*
 * 공지 상세 화면 (#30).
 *
 * 누구나 본다 (board USER-STORIES 2절). 수정과 삭제 버튼은 #33에서 들어온다.
 *
 * 본문은 글자로만 출력한다. dangerouslySetInnerHTML을 쓰지 않고 줄바꿈은 CSS로 보여 준다
 * (board backend 4-2, docs/security/secure-coding.md 4절, CWE-79).
 */
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ApiError } from '../../lib/api'
import { toDateText } from '../../lib/date'
import { fetchNotice } from './api'
import s from './board.module.css'
import { isEdited, type Notice } from './types'

/** 경로의 noticeId는 1 이상의 정수만 받는다 (4-2-2). 아니면 부르지 않고 없는 글로 다룬다. */
function readNoticeId(raw: string | undefined): number | null {
  const parsed = Number(raw)
  if (!Number.isInteger(parsed) || parsed < 1) return null
  return parsed
}

/**
 * 받아 둔 결과. id는 어느 글의 결과인지다.
 *
 * 받는 중이라는 상태를 따로 두지 않고, id가 지금 보려는 글과 다르면 받는 중으로 본다.
 * 효과 안에서 setState로 비우면 렌더가 한 번 더 돌고 린터가 막는다 (react/set-state-in-effect).
 */
type Loaded = {
  id: number
  /** 글, 없는 글(`missing`), 그 밖의 실패(`failed`) */
  result: Notice | 'missing' | 'failed'
}

export function NoticeDetailPage() {
  const noticeId = readNoticeId(useParams().noticeId)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const result =
    loaded !== null && loaded.id === noticeId ? loaded.result : null

  useEffect(() => {
    if (noticeId === null) return
    let alive = true
    fetchNotice(noticeId)
      .then((notice) => {
        if (alive) setLoaded({ id: noticeId, result: notice })
      })
      .catch((error: unknown) => {
        if (!alive) return
        // 화면은 message가 아니라 code로 분기한다 (api.md 3절). 다른 게시판의 글 번호로 와도
        // 서버가 없는 공지와 같게 404를 준다 (4-2-4).
        const missing =
          error instanceof ApiError && error.code === 'POST_NOT_FOUND'
        setLoaded({ id: noticeId, result: missing ? 'missing' : 'failed' })
      })
    return () => {
      alive = false
    }
  }, [noticeId])

  // 주소가 글 번호 모양이 아니면 서버에 묻지 않는다. 없는 글과 같은 화면을 보여 준다.
  if (noticeId === null || result === 'missing') {
    return <Dead message="없는 공지입니다. 지워졌거나 주소가 잘못되었습니다." />
  }

  if (result === 'failed') {
    return <Dead message="공지를 불러오지 못했습니다." />
  }

  if (result === null) {
    return (
      <div className={s.page}>
        <p className={s.empty}>공지를 불러오는 중입니다.</p>
      </div>
    )
  }

  return (
    <div className={s.page}>
      <Link className={s.backLink} to="/notice">
        공지 목록으로
      </Link>

      <article className={s.article}>
        <h1 className={s.articleTitle}>{result.title}</h1>

        <p className={s.articleMeta}>
          <span className={s.author}>{result.author.name}</span>
          <time className={s.metaDate} dateTime={result.createdAt}>
            {toDateText(result.createdAt)}
          </time>
          {/* 고친 적이 있으면 알린다 (4-2-4). 고친 시각이 아니라 고쳐졌다는 사실만 적는다. */}
          {isEdited(result) && <span className={s.edited}>수정됨</span>}
        </p>

        <div className={s.content}>{result.content}</div>
      </article>
    </div>
  )
}

/** 보여 줄 글이 없는 화면. 안내만 두지 않고 목록으로 돌아갈 길을 같이 준다 (5-3 표). */
function Dead({ message }: { message: string }) {
  return (
    <div className={s.page}>
      <p className={s.warning} role="alert">
        {message}
      </p>
      <Link className={s.button} to="/notice">
        공지 목록으로
      </Link>
    </div>
  )
}
