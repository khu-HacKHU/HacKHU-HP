/*
 * 공지 작성과 수정 화면 (#33).
 *
 * 두 화면이 같은 폼이다. 쓰기와 고치기는 보내는 경로와 성공한 뒤 가는 곳만 다르고, 입력 규칙과
 * 오류 표시가 같다 (board backend 4-2-5, 4-2-6). 따로 두면 한쪽만 고치는 일이 생긴다.
 *
 * 버튼을 숨기는 것과 이 화면을 막는 것은 모두 편의일 뿐이고 권한 검사는 서버가 한다
 * (frontend/AGENTS.md "코드 규칙").
 */
import { useEffect, useId, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError } from '../../lib/api'
import { useAuth } from '../../lib/useAuth'
import { createNotice, fetchNotice, updateNotice } from './api'
import s from './board.module.css'
import { canEditNotice, canWriteNotice } from './permissions'
import { CONTENT_MAX, TITLE_MAX, type Notice } from './types'

type Props = {
  /** 고치는 화면이면 true. 주소는 /notice/:noticeId/edit다. */
  editing?: boolean
}

/** 경로의 noticeId는 1 이상의 정수만 받는다 (4-2-2). */
function readNoticeId(raw: string | undefined): number | null {
  const parsed = Number(raw)
  if (!Number.isInteger(parsed) || parsed < 1) return null
  return parsed
}

/**
 * 고칠 글을 받아 둔 결과. 받는 중은 상태로 두지 않고 id가 다른 것으로 안다.
 *
 * 권한은 받아 온 작성자와 비교해 따로 판단한다. 읽기는 공개라 403이 오지 않는다 (4-2-4).
 */
type Loaded = {
  id: number
  result: Notice | 'missing' | 'failed'
}

export function NoticeFormPage({ editing = false }: Props) {
  const navigate = useNavigate()
  const { session, restoring } = useAuth()
  const user = session?.user ?? null

  // 훅은 조건 없이 부른다. 쓰는 화면에는 주소에 글 번호가 없어서 editing으로만 가른다.
  const params = useParams()
  const noticeId = editing ? readNoticeId(params.noticeId) : null

  const titleId = useId()
  const contentId = useId()
  const errorId = useId()
  const titleErrorId = useId()
  const contentErrorId = useId()

  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const origin =
    loaded !== null && loaded.id === noticeId ? loaded.result : null

  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [failure, setFailure] = useState<ApiError | string | null>(null)
  const [sending, setSending] = useState(false)

  // 고치는 화면은 원래 값을 받아 입력창에 채운다. 바꾸지 않는 값도 그대로 보내야 한다 (4-2-6).
  useEffect(() => {
    if (noticeId === null) return
    let alive = true
    fetchNotice(noticeId)
      .then((notice) => {
        if (!alive) return
        setLoaded({ id: noticeId, result: notice })
        setTitle(notice.title)
        setContent(notice.content)
      })
      .catch((error: unknown) => {
        if (!alive) return
        const code = error instanceof ApiError ? error.code : ''
        setLoaded({
          id: noticeId,
          result: code === 'POST_NOT_FOUND' ? 'missing' : 'failed',
        })
      })
    return () => {
      alive = false
    }
  }, [noticeId])

  const canSubmit = title.trim() !== '' && content.trim() !== '' && !sending

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!canSubmit) return
    setFailure(null)
    setSending(true)
    // 제목은 앞뒤 공백을 지운 값으로 판단한다 (4-2-5). 서버도 같게 지우지만 보내는 값을 맞춘다.
    const body = { title: title.trim(), content }
    try {
      const saved =
        noticeId === null
          ? await createNotice(body)
          : await updateNotice(noticeId, body)
      navigate(`/notice/${saved.id}`, { replace: true })
    } catch (caught) {
      setFailure(
        caught instanceof ApiError
          ? caught
          : '연결하지 못했습니다. 잠시 후 다시 시도해 주세요.',
      )
      setSending(false)
    }
  }

  // 로그인 상태를 복구하는 중에는 권한을 단정하지 않는다. 안내가 깜빡이는 것을 막는다.
  if (restoring) return null

  if (editing && noticeId === null) {
    return <Dead message="없는 공지입니다. 주소가 잘못되었습니다." />
  }

  if (!canWriteNotice(user)) {
    return <Dead message="공지는 운영진만 쓸 수 있습니다." />
  }

  if (editing) {
    if (origin === 'missing') {
      return (
        <Dead message="없는 공지입니다. 지워졌거나 주소가 잘못되었습니다." />
      )
    }
    if (origin === 'failed') {
      return <Dead message="공지를 불러오지 못했습니다." />
    }
    if (origin === null) {
      return (
        <div className={s.page}>
          <p className={s.empty}>공지를 불러오는 중입니다.</p>
        </div>
      )
    }
    if (!canEditNotice(user, origin.author.id)) {
      return <Dead message="이 공지를 고칠 권한이 없습니다." />
    }
  }

  const fieldError = failure instanceof ApiError ? failure : null
  const titleReason = fieldError?.reasonFor('title') ?? null
  const contentReason = fieldError?.reasonFor('content') ?? null
  const wholeMessage =
    typeof failure === 'string'
      ? failure
      : fieldError === null
        ? null
        : // 필드별 사유가 오면 입력창 옆에 붙이므로 위쪽 안내는 비운다 (5-3 표).
          titleReason === null && contentReason === null
          ? messageOf(fieldError)
          : null

  const backTo = noticeId === null ? '/notice' : `/notice/${noticeId}`

  return (
    <div className={s.page}>
      <div className={s.head}>
        <p className={s.label}>
          <span className={s.dot} aria-hidden="true" />
          NOTICE
        </p>
        <h1 className={s.title}>{editing ? '공지 고치기' : '공지 쓰기'}</h1>
      </div>

      <form className={s.form} onSubmit={onSubmit} noValidate>
        {wholeMessage !== null && (
          <p className={s.warning} id={errorId} role="alert">
            {wholeMessage}
          </p>
        )}

        <div className={s.field}>
          <label className={s.fieldLabel} htmlFor={titleId}>
            제목
          </label>
          <input
            className={s.input}
            id={titleId}
            name="title"
            type="text"
            maxLength={TITLE_MAX}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            aria-invalid={titleReason !== null}
            aria-describedby={titleReason === null ? undefined : titleErrorId}
          />
          {titleReason !== null && (
            <p className={s.fieldError} id={titleErrorId}>
              {titleReason}
            </p>
          )}
        </div>

        <div className={s.field}>
          <label className={s.fieldLabel} htmlFor={contentId}>
            본문
          </label>
          <textarea
            className={s.textarea}
            id={contentId}
            name="content"
            rows={16}
            maxLength={CONTENT_MAX}
            value={content}
            onChange={(event) => setContent(event.target.value)}
            aria-invalid={contentReason !== null}
            aria-describedby={
              contentReason === null ? undefined : contentErrorId
            }
          />
          {contentReason !== null && (
            <p className={s.fieldError} id={contentErrorId}>
              {contentReason}
            </p>
          )}
          <p className={s.hint}>
            글자만 쓸 수 있습니다. 줄바꿈은 쓴 그대로 보입니다.
          </p>
        </div>

        <div className={s.actions}>
          <button
            className={s.primaryButton}
            type="submit"
            disabled={!canSubmit}
          >
            {sending ? '올리는 중' : editing ? '공지 고치기' : '공지 올리기'}
          </button>
          <Link className={s.button} to={backTo}>
            취소
          </Link>
        </div>
      </form>
    </div>
  )
}

/** 폼을 보여 줄 수 없는 화면. 안내만 두지 않고 목록으로 돌아갈 길을 같이 준다. */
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

/** 필드별 사유가 없는 실패를 한 줄로 바꾼다 (board backend 5-3 표). */
function messageOf(error: ApiError): string {
  if (error.code === 'POST_FORBIDDEN') {
    return '이 공지를 고칠 권한이 없습니다.'
  }
  if (error.status === 403) {
    return '공지는 운영진만 쓸 수 있습니다.'
  }
  if (error.status === 404) {
    return '없는 공지입니다. 지워졌거나 주소가 잘못되었습니다.'
  }
  if (error.status === 400) {
    return '제목과 본문을 확인해 주세요.'
  }
  return '올리지 못했습니다. 잠시 후 다시 시도해 주세요.'
}
