import '../../styles/notice-view.css'
/*
 * 공지 목록 화면 (#30).
 *
 * 누구나 본다. 로그인하지 않은 방문자에게도 목록과 글이 보인다 (board USER-STORIES 2절).
 * 운영진과 관리자에게만 공지 작성 버튼을 표시한다.
 *
 * 주소에 페이지를 남긴다. 공지는 공개라 링크를 공유하고 검색에 노출되어야 한다
 * (docs/spec/DECISIONS.md D7). 보이는 번호와 같게 주소도 1부터 세고, 서버가 0부터 세므로
 * (4-2-3) 요청을 보낼 때만 하나를 뺀다.
 */
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router'
import { useReflow } from '../../lib/useReflow'
import { NoticePoster } from '../../components/NoticePoster'

import { BoardHeader } from '../../components/BoardHeader'
import { NoticeEditor, type Draft } from './NoticeEditor'
import { useAuth } from '../../lib/useAuth'
import { canWriteNotice } from './permissions'
import m from './NoticeEditor.module.css'
import shell from '../../components/BoardShell.module.css'
import { fetchNotices } from './api'
import s from './board.module.css'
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

export function NoticeListPage({
  revision = 0,
  creating = false,
}: {
  revision?: number
  creating?: boolean
}) {
  const { session, restoring } = useAuth()
  const navigate = useNavigate()
  const canWrite = canWriteNotice(session?.user ?? null)
  const list = useRef<HTMLDivElement>(null)
  const [published, setPublished] = useState<number | null>(null)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<Draft>({
    title: '',
    content: '',
  })
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const visible = (currentPage: NoticePage) =>
    currentPage.content.filter((n) =>
      n.title.toLowerCase().includes(query.trim().toLowerCase()),
    )
  const page = readPage(params.get('page'))

  // 같은 페이지를 다시 시도할 수 있게 횟수를 센다. 페이지만으로는 key가 그대로다.
  const [attempt, setAttempt] = useState(0)
  const key = `${page}:${attempt}`

  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const current = loaded !== null && loaded.key === key ? loaded : null

  const returnToLastPage = useEffectEvent((total: number) => {
    const next = new URLSearchParams(params)
    next.set('page', String(Math.max(1, total)))
    setParams(next, { replace: true })
  })
  // alive로 끊는 것은 빠르게 페이지를 넘길 때 늦게 온 응답이 뒤에 덮어쓰지 않게 하려는 것이다.
  useEffect(() => {
    let alive = true
    fetchNotices(page - 1)
      .then((result) => {
        if (!alive) return
        if (
          revision &&
          page > 1 &&
          !result.content.length &&
          result.totalPages < page
        ) {
          returnToLastPage(result.totalPages)
          return
        }
        setLoaded({ key, page: result })
      })
      .catch(() => {
        if (alive) setLoaded({ key, page: null })
      })
    return () => {
      alive = false
    }
  }, [key, page, revision])

  // 다른 글이 동시에 올라와도 서버가 돌려준 글의 표지에서만 펼친다.
  useLayoutEffect(() => {
    if (published === null) return
    const cancel = () => setPublished(null)
    window.addEventListener('pointerdown', cancel, true)
    window.addEventListener('keydown', cancel, true)
    let animation: Animation | undefined
    let active = true
    if (current && page === 1 && !creating && !query) {
      const poster = list.current?.querySelector<HTMLAnchorElement>(
        'a[data-post="' + published + '"]',
      )
      if (poster) {
        poster.scrollIntoView?.({ block: 'nearest', behavior: 'instant' })
        if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
          animation = poster.animate?.(
            [
              { opacity: 0, transform: 'translateY(12px) scale(.975)' },
              { opacity: 1, transform: 'none' },
            ],
            { duration: 340, easing: 'cubic-bezier(.22,.75,.18,1)' },
          )
        }
      }
      // 포스터 링크의 진입 경로와 닫을 때의 초점 복귀를 그대로 사용한다.
      const open = () => {
        if (!active) return
        setPublished(null)
        if (poster) poster.click()
        else void navigate('/notice/' + published)
      }
      if (animation) void animation.finished.then(open, open)
      else queueMicrotask(open)
    }
    return () => {
      active = false
      animation?.cancel()
      window.removeEventListener('pointerdown', cancel, true)
      window.removeEventListener('keydown', cancel, true)
    }
  }, [published, current, page, creating, query, navigate])

  function goToPage(next: number) {
    const nextParams = new URLSearchParams(params)
    if (next === 1) nextParams.delete('page')
    else nextParams.set('page', String(next))
    setParams(nextParams)
  }

  const displayed = current ?? (published ? loaded : null)
  if (creating && !restoring && !canWrite)
    return <Navigate replace to="/notice" />
  return (
    <div ref={list} className={s.listPage}>
      <div className={m.root + ' ' + shell.noticeHeader}>
        <BoardHeader
          title="공지"
          query={query}
          placeholder="현재 페이지 제목 검색"
          onSearch={(value) => {
            const next = new URLSearchParams(params)
            if (value) next.set('q', value)
            else next.delete('q')
            setParams(next, { replace: true })
          }}
          action={
            canWrite
              ? { label: '공지 작성', open: () => setEditing(true) }
              : undefined
          }
        />
        {canWrite && (creating || editing) && (
          <NoticeEditor
            draft={draft}
            close={(form) => {
              setDraft(form)
              setEditing(false)
              if (creating) void navigate('/notice', { replace: true })
            }}
            done={(saved) => {
              setDraft({ title: '', content: '' })
              setEditing(false)
              setPublished(saved.id)
              if (creating || params.size)
                void navigate('/notice', { replace: true })
              setAttempt((n) => n + 1)
            }}
          />
        )}
      </div>

      {displayed === null ? (
        <p className={s.empty}>공지를 불러오는 중입니다.</p>
      ) : displayed.page === null ? (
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
          {/* 새 목록에선 기존 표지의 이동과 새 글의 펼침을 겹치지 않는다. */}
          <NoticeTable
            key={displayed.key}
            notices={visible(displayed.page)}
            searching={!!query.trim()}
          />
          <Pagination
            page={page}
            totalPages={displayed.page.totalPages}
            onChange={goToPage}
          />
        </>
      )}
    </div>
  )
}

function NoticeTable({
  notices,
  searching,
}: {
  notices: NoticePage['content']
  searching: boolean
}) {
  const grid = useReflow<HTMLUListElement>(
    '[data-id]',
    notices.map((n) => n.id).join(','),
  )
  if (!notices.length)
    return (
      <p className={s.empty}>
        {searching ? '일치하는 공지가 없습니다.' : '아직 공지가 없습니다.'}
      </p>
    )
  return (
    <ul ref={grid} className={s.grid}>
      {notices.map((notice, index) => (
        <li
          key={notice.id}
          data-id={notice.id}
          data-lead={index === 0 ? '' : undefined}
        >
          <NoticePoster notice={notice} items={notices}>
            <small>{notice.author.name}</small>
          </NoticePoster>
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
