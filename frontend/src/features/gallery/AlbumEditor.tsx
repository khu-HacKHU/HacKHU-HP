import type { AlbumDetail } from './types'
import { useState, useEffect, useRef } from 'react'
import { Modal } from '../../components/Modal'
import { createAlbum, uploadPhotos } from './upload'
import { canRetryCreate, uploadErrorMessage } from './uploadErrors'
import {
  validatePhotos,
  validateTitle,
  validateEventDate,
  todayString,
  MAX_TITLE_LENGTH,
} from './validation'
import s from './gallery.module.css'

function Preview({ file }: { file: File }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [failed, setFailed] = useState<File | null>(null)
  useEffect(() => {
    const canvas = ref.current!
    let active = true
    canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height)
    async function draw() {
      const bitmap = await createImageBitmap(file)
      try {
        if (!active) return
        const { width, height } = canvas
        const scale = Math.max(width / bitmap.width, height / bitmap.height)
        const w = bitmap.width * scale
        const h = bitmap.height * scale
        canvas
          .getContext('2d')
          ?.drawImage(bitmap, (width - w) / 2, (height - h) / 2, w, h)
      } finally {
        bitmap.close()
      }
    }
    draw().catch(() => {
      if (active) setFailed(file)
    })
    return () => {
      active = false
    }
  }, [file])
  return (
    <>
      {failed === file && <small>{file.name} 미리보기 불가</small>}
      <canvas
        hidden={failed === file}
        ref={ref}
        width={216}
        height={144}
        role="img"
        aria-label={file.name}
      />
    </>
  )
}
export function AlbumEditor({
  close,
  done,
}: {
  close: () => void
  done: (album: AlbumDetail) => void
}) {
  const [files, setFiles] = useState<File[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [uploaded, setUploaded] = useState<string[] | null>(null)
  const today = todayString()
  return (
    <Modal label="사진 올리기" busy={busy} close={close}>
      <form
        className={s.editor}
        onSubmit={async (e) => {
          e.preventDefault()
          if (busy) return
          const fields = new FormData(e.currentTarget)
          const title = String(fields.get('title')).trim()
          const eventDate = String(fields.get('eventDate'))
          const invalid =
            validateTitle(title) ??
            validateEventDate(eventDate) ??
            validatePhotos(files)
          if (invalid) {
            setError(invalid)
            return
          }
          setBusy(true)
          setError('')
          let uploadIds = uploaded
          try {
            if (!uploadIds)
              uploadIds = (await uploadPhotos(title, eventDate, files))
                .uploadIds
            done(await createAlbum({ title, eventDate, uploadIds }))
          } catch (e) {
            setUploaded(canRetryCreate(e) ? uploadIds : null)
            setError(uploadErrorMessage(e))
            setBusy(false)
          }
        }}
      >
        <h2>사진 올리기</h2>
        <label>
          앨범 제목
          <input
            required
            disabled={busy}
            maxLength={MAX_TITLE_LENGTH}
            name="title"
            placeholder="어떤 날이었나요?"
          />
        </label>
        <label>
          활동 날짜
          <input
            type="date"
            required
            disabled={busy}
            name="eventDate"
            max={today}
            defaultValue={today}
          />
        </label>
        <label>
          사진 선택
          <input
            type="file"
            multiple
            disabled={busy}
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              const next = Array.from(e.target.files ?? []),
                invalid = validatePhotos(next)
              setFiles(invalid ? [] : next)
              setUploaded(null)
              setError(invalid ?? '')
              if (invalid) e.target.value = ''
            }}
          />
        </label>
        <small>
          첫 사진이 표지가 됩니다. JPG·PNG·WebP, 각 10MB 이하, 최대 20장
        </small>
        {files.length > 0 && (
          <div className={s.strip}>
            {files.map((f, i) => (
              <Preview key={i} file={f} />
            ))}
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        <button className={s.submit} disabled={busy}>
          {busy
            ? '올리는 중…'
            : uploaded
              ? '앨범 만들기 다시 시도'
              : '앨범 만들기'}
        </button>
      </form>
    </Modal>
  )
}
