import { useState, useId, type FormEvent } from 'react'
import { Modal } from '../../components/Modal'
import shell from '../../components/BoardShell.module.css'
import { ApiError } from '../../lib/api'
import { createNotice, updateNotice } from './api'
import { TITLE_MAX, CONTENT_MAX, type Notice, type NoticeWrite } from './types'
import s from './NoticeEditor.module.css'

export type Draft = NoticeWrite
export function NoticeEditor({
  item,
  draft,
  close,
  done,
}: {
  item?: Notice
  draft: Draft
  close: (value: Draft) => void
  done: (saved: Notice) => void
}) {
  const noticeId = item?.id ?? null
  const label = item ? '공지 수정' : '공지 작성'
  const [title, setTitle] = useState(item?.title ?? draft.title)
  const [content, setContent] = useState(item?.content ?? draft.content)
  const [failure, setFailure] = useState<ApiError | string | null>(null)
  const [sending, setSending] = useState(false)
  const titleId = useId(),
    contentId = useId(),
    errorId = useId(),
    titleErrorId = useId(),
    contentErrorId = useId()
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
      setSending(false)
      done(saved)
    } catch (caught) {
      setFailure(
        caught instanceof ApiError
          ? caught
          : '연결하지 못했습니다. 잠시 후 다시 시도해 주세요.',
      )
      setSending(false)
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

  return (
    <Modal label={label} busy={sending} close={() => close({ title, content })}>
      <form className={s.editor} onSubmit={onSubmit} noValidate>
        <h2>{label}</h2>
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
            disabled={sending}
            placeholder="제목"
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
            rows={7}
            disabled={sending}
            placeholder="공지 내용을 적어 주세요."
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
        </div>
        <div className={s.between}>
          <small>
            {content.length.toLocaleString()} / {CONTENT_MAX.toLocaleString()}
          </small>
          <button className={shell.primary} type="submit" disabled={!canSubmit}>
            {sending ? '저장 중…' : item ? '수정하기' : '게시하기'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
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
export function Confirm({
  title,
  close,
  remove,
}: {
  title: string
  close: () => void
  remove: () => Promise<void>
}) {
  const [busy, wait] = useState(false),
    [error, warn] = useState('')
  return (
    <Modal label="삭제 확인" close={close} busy={busy}>
      <div className={s.editor}>
        <h2>삭제하시겠어요?</h2>
        <p>{title}</p>
        {error && <p role="alert">{error}</p>}
        <div className={s.between}>
          <button onClick={close} disabled={busy}>
            취소
          </button>
          <button
            className={shell.primary}
            disabled={busy}
            onClick={async () => {
              wait(true)
              try {
                await remove()
                close()
              } catch (e) {
                warn(
                  e instanceof ApiError && e.status === 403
                    ? '이 공지를 삭제할 권한이 없습니다.'
                    : e instanceof ApiError && e.status === 404
                      ? '이미 삭제된 공지입니다.'
                      : '삭제하지 못했습니다. 다시 시도해 주세요.',
                )
                wait(false)
              }
            }}
          >
            삭제
          </button>
        </div>
      </div>
    </Modal>
  )
}
