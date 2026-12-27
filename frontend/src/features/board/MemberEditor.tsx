import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ApiError } from '../../lib/api'
import { Modal } from '../../components/Modal'
import shell from '../../components/BoardShell.module.css'
import {
  archiveDetail,
  fileSpec,
  reason,
  upload,
  write,
  type Uploaded,
  type Item,
  type Section,
  type Attachment,
} from './memberApi'
const TITLE_MAX = 100
const CONTENT_MAX = 10_000
import s from './members.module.css'

export type Draft = {
  title: string
  content: string
  options: string[]
  files: File[]
}
const blank: Draft = { title: '', content: '', options: [], files: [] }
export function MemberEditor({
  section,
  item,
  draft,
  close,
  done,
}: {
  section: Section
  item?: Pick<Item, 'id' | 'title' | 'content'>
  draft: Draft
  close: (draft: Draft) => void
  done: () => void
}) {
  const archive = section === 'ARCHIVE'
  const [form, set] = useState<Draft>(
    item ? { ...blank, title: item.title, content: item.content } : draft,
  )
  const { title, content, files, options } = form
  const [existing, retain] = useState<Attachment[] | null>(
    archive && item ? null : [],
  )
  const [error, warn] = useState('')
  const [busy, wait] = useState(false)
  // 새 글 초안을 다시 열어도 이전 편집에서 받은 ID는 넘기지 않는다.
  const uploaded = useRef(new Map<File, Uploaded>())
  const saving = useRef<AbortController | null>(null)
  useLayoutEffect(() => () => saving.current?.abort(), [])
  const label = item ? '글 수정' : archive ? '자료 올리기' : '새 글 쓰기'
  useEffect(() => {
    if (!archive || !item) return
    let live = true
    archiveDetail(item.id)
      .then((data) => {
        if (live) retain(data.attachments)
      })
      .catch((e) => {
        if (live) warn(reason(e))
      })
    return () => {
      live = false
    }
  }, [archive, item])
  async function save() {
    if (!existing || saving.current) return
    const labels = options.map((t) => t.trim())
    if (labels.some((t) => !t) || new Set(labels).size !== labels.length) {
      warn('투표 항목을 서로 다르게 입력해 주세요.')
      return
    }
    const controller = new AbortController()
    saving.current = controller
    const { signal } = controller
    wait(true)
    try {
      const uploadIds = archive
        ? await upload(files, uploaded.current, signal)
        : []
      signal.throwIfAborted()
      await write(
        section,
        item?.id,
        { title: title.trim(), content },
        labels,
        uploadIds,
        existing.map((a) => a.id),
        signal,
      )
      if (!signal.aborted) done()
    } catch (e) {
      if (signal.aborted) return
      // 확정이 거부되면 서버는 요청에 포함된 미확정 첨부를 모두 폐기한다.
      if (e instanceof ApiError && e.code === 'POST_INVALID_UPLOAD')
        uploaded.current.clear()
      saving.current = null
      warn(reason(e))
      wait(false)
    }
  }
  return (
    <Modal label={label} busy={busy} close={() => close(form)}>
      <form
        className={s.editor}
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <h2>{label}</h2>
        <input
          required
          disabled={busy}
          aria-label="제목"
          placeholder="제목"
          maxLength={TITLE_MAX}
          value={title}
          onChange={(e) => set({ ...form, title: e.target.value })}
        />
        <textarea
          required
          disabled={busy}
          aria-label="내용"
          placeholder={
            archive
              ? '자료 소개와 미리 볼 내용을 문단별로 적어 주세요.'
              : '부원들과 나눌 이야기를 적어 주세요.'
          }
          maxLength={CONTENT_MAX}
          value={content}
          onChange={(e) => set({ ...form, content: e.target.value })}
        />
        {archive ? (
          <div className={s.options}>
            <label>
              첨부파일 · 최대 5개, 각 20MB 이하
              <input
                type="file"
                multiple
                disabled={busy || !existing}
                accept=".pdf,.pptx,.xlsx,.docx"
                onChange={(e) => {
                  const selected = Array.from(e.target.files ?? [])
                  const next = [...new Set([...files, ...selected])]
                  e.target.value = ''
                  try {
                    if (next.length + (existing?.length ?? 0) > 5)
                      throw new Error('파일은 최대 5개까지 올릴 수 있습니다.')
                    next.forEach(fileSpec)
                    set({ ...form, files: next })
                    warn('')
                  } catch (err) {
                    warn(reason(err))
                  }
                }}
              />
            </label>
            <small>PDF · DOCX · PPTX · XLSX</small>
            {existing?.map((f) => (
              <button
                key={f.id}
                type="button"
                disabled={busy}
                onClick={() => retain(existing.filter((a) => a.id !== f.id))}
              >
                {f.fileName} ×
              </button>
            ))}
            {files.map((f, i) => (
              <button
                type="button"
                key={i}
                disabled={busy}
                onClick={() => {
                  uploaded.current.delete(f)
                  set({ ...form, files: files.filter((_, k) => k !== i) })
                }}
              >
                {f.name} ×
              </button>
            ))}
          </div>
        ) : (
          section === 'FREE' &&
          !item && (
            <div className={s.options}>
              {options.map((v, i) => (
                <input
                  key={i}
                  aria-label={'투표 항목 ' + (i + 1)}
                  placeholder={'투표 항목 ' + (i + 1)}
                  maxLength={60}
                  value={v}
                  disabled={busy}
                  onChange={(e) =>
                    set({
                      ...form,
                      options: options.map((t, k) =>
                        k === i ? e.target.value : t,
                      ),
                    })
                  }
                />
              ))}
              <div className={s.manage}>
                {options.length < 5 && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      set({
                        ...form,
                        options: options.length ? [...options, ''] : ['', ''],
                      })
                    }
                  >
                    {options.length ? '+ 항목 추가' : '+ 투표 만들기'}
                  </button>
                )}
                {options.length > 0 && (
                  <button
                    disabled={busy}
                    type="button"
                    onClick={() =>
                      set({
                        ...form,
                        options:
                          options.length === 2 ? [] : options.slice(0, -1),
                      })
                    }
                  >
                    {options.length === 2 ? '투표 취소' : '마지막 항목 삭제'}
                  </button>
                )}
              </div>
            </div>
          )
        )}
        {error && (
          <p role="alert" className={s.error}>
            {error}
          </p>
        )}
        <div className={s.between}>
          <small>{content.length.toLocaleString()} / 10,000</small>
          <button
            className={shell.primary}
            disabled={!existing || busy || !title.trim() || !content.trim()}
          >
            {busy ? '저장 중…' : item ? '수정하기' : '게시하기'}
          </button>
        </div>
      </form>
    </Modal>
  )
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
                warn(reason(e))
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
