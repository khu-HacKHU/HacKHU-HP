/*
 * 공지 목록 화면 (#30).
 *
 * 누구나 본다. 로그인하지 않은 방문자에게도 목록과 글이 보인다 (board USER-STORIES 2절).
 * 글쓰기 버튼은 운영진에게만 보인다. 숨기는 것은 편의일 뿐이고 권한 검사는 서버가 한다 (#33).
 *
 * 주소에 페이지를 남긴다. 공지는 공개라 링크를 공유하고 검색에 노출되어야 한다
 * (docs/spec/DECISIONS.md D7). 보이는 번호와 같게 주소도 1부터 세고, 서버가 0부터 세므로
 * (4-2-3) 요청을 보낼 때만 하나를 뺀다.
 */
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { toDateText } from '../../lib/date'
import { useAuth } from '../../lib/useAuth'
import { fetchNotices } from './api'
import s from './board.module.css'
import { canWriteNotice } from './permissions'
import type { NoticePage } from './types'

/** 주소의 page를 1 이상의 정수로 읽는다. 없거나 이상한 값이면 첫 페이지다. */
function readPage(raw: string | null): number {
  const parsed = Number(raw)
  if (!Number.isInteger(parsed) || parsed < 1) return 1
  return parsed
}

/**
 * 받아 둔 결과. key는 어느 요청의 결과인지다.
 *
 * 받는 중이라는 상태를 따로 두지 않고, key가 지금 보려는 것과 다르면 받는 중으로 본다.
 * 효과 안에서 setState로 비우면 렌더가 한 번 더 돌고 린터가 막는다 (react/set-state-in-effect).
 */
type Loaded = {
  key: string
  page: NoticePage | null // null = 못 받았다
}

export function NoticeListPage() {
  const [params, setParams] = useSearchParams()
  const page = readPage(params.get('page'))
  const { session, restoring } = useAuth()

  // 같은 페이지를 다시 시도할 수 있게 횟수를 센다. 페이지만으로는 key가 그대로다.
  const [attempt, setAttempt] = useState(0)
  const key = `${page}:${attempt}`

  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const current = loaded !== null && loaded.key === key ? loaded : null

  // alive로 끊는 것은 빠르게 페이지를 넘길 때 늦게 온 응답이 뒤에 덮어쓰지 않게 하려는 것이다.
  useEffect(() => {
    let alive = true
    fetchNotices(page - 1)
      .then((result) => {
        if (alive) setLoaded({ key, page: result })
      })
      .catch(() => {
        if (alive) setLoaded({ key, page: null })
      })
    return () => {
      alive = false
    }
  }, [key, page])

  function goToPage(next: number) {
    setParams(next === 1 ? {} : { page: String(next) })
  }

  return (
    <div className={s.page}>
      <div className={s.headRowTop}>
        <div className={s.head}>
          <p className={s.label}>
            <span className={s.dot} aria-hidden="true" />
            NOTICE
          </p>
          <h1 className={s.title}>공지</h1>
        </div>
        {/* 복구가 끝나기 전에는 버튼을 두지 않는다. 나타났다 사라지는 것을 막는다. */}
        {!restoring && canWriteNotice(session?.user ?? null) && (
          <Link className={s.primaryButton} to="/notice/new">
            공지 쓰기
          </Link>
        )}
      </div>

      <p className={s.lead}>운영진이 올린 동아리 소식입니다.</p>

      {current === null ? (
        <p className={s.empty}>공지를 불러오는 중입니다.</p>
      ) : current.page === null ? (
        <>
          <p className={s.warning} role="alert">
            공지를 불러오지 못했습니다.
          </p>
          <button
            type="button"
            className={s.button}
            onClick={() => setAttempt((n) => n + 1)}
          >
            다시 시도
          </button>
        </>
      ) : (
        <>
          <NoticeTable notices={current.page.content} />
          <Pagination
            page={page}
            totalPages={current.page.totalPages}
            onChange={goToPage}
          />
        </>
      )}
    </div>
  )
}

/* 게시판 표 (디자인 시스템 6-5). 760px보다 좁으면 줄 단위로 바뀐다 (4절). */
function NoticeTable({ notices }: { notices: NoticePage['content'] }) {
  if (notices.length === 0) {
    return <p className={s.empty}>아직 공지가 없습니다.</p>
  }
  return (
    <ul className={s.rows}>
      {/* 머리글은 칸 이름을 알려 주는 장식이다. 줄 전체가 링크라 읽기 순서에서는 뺀다. */}
      <li className={s.headRow} aria-hidden="true">
        <span className={s.colTitle}>제목</span>
        <span className={s.colAuthor}>작성자</span>
        <span className={s.colDate}>작성일</span>
      </li>
      {notices.map((notice) => (
        <li key={notice.id}>
          {/* 줄 전체가 링크다. 제목만 누를 수 있게 하면 표에서 누를 자리를 찾아야 한다. */}
          <Link className={s.row} to={`/notice/${notice.id}`}>
            <span className={s.colTitle}>{notice.title}</span>
            <span className={s.colAuthor}>{notice.author.name}</span>
            <time className={s.colDate} dateTime={notice.createdAt}>
              {toDateText(notice.createdAt)}
            </time>
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** 지금 페이지 주변만 보여 줄 번호. 양 끝에서는 보이는 개수를 유지한다. */
function pageWindow(page: number, totalPages: number, span = 5): number[] {
  const start = Math.max(
    1,
    Math.min(page - Math.floor(span / 2), totalPages - span + 1),
  )
  const end = Math.min(totalPages, start + span - 1)
  const numbers: number[] = []
  for (let i = start; i <= end; i += 1) numbers.push(i)
  return numbers
}

/* 페이지 번호 (디자인 시스템 6-5). mono, 지금 페이지는 lilac 테두리와 글자. */
function Pagination({
  page,
  totalPages,
  onChange,
}: {
  page: number
  totalPages: number
  onChange: (page: number) => void
}) {
  if (totalPages <= 1) return null

  return (
    <nav className={s.pagination} aria-label="공지 목록 페이지">
      <button
        type="button"
        className={s.pageStep}
        onClick={() => onChange(page - 1)}
        disabled={page <= 1}
      >
        이전
      </button>
      {pageWindow(page, totalPages).map((number) => (
        <button
          type="button"
          key={number}
          className={number === page ? s.pageNowButton : s.pageButton}
          onClick={() => onChange(number)}
          // 지금 페이지는 눌러도 같은 화면이다. 화면 읽기 프로그램에 어디인지 알린다.
          aria-current={number === page ? 'page' : undefined}
        >
          {number}
        </button>
      ))}
      <button
        type="button"
        className={s.pageStep}
        onClick={() => onChange(page + 1)}
        disabled={page >= totalPages}
      >
        다음
      </button>
    </nav>
  )
}
