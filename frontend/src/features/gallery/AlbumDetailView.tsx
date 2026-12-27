import { useLayoutEffect, useRef, useState } from 'react'
import { Button } from '../../components/Button'
import { AlbumImage } from '../../components/AlbumImage'
import { usePhotoMotion } from './usePhotoMotion'
import type { AlbumDetail } from './types'
import s from './gallery.module.css'

type Props = {
  album: AlbumDetail
  index?: number
  prev?: AlbumDetail
  next?: AlbumDetail
  onMove?: (id: number, index: number) => void
  onBack: () => void
  onDelete?: () => void
  deleting?: boolean
  error?: string
}
export function AlbumDetailView({
  album,
  index = 0,
  prev,
  next,
  onMove,
  onBack,
  onDelete,
  deleting = false,
  error,
}: Props) {
  const [confirm, setConfirm] = useState<number | null>(null)
  const confirming = confirm === album.id
  const photos = [...album.photos].sort((a, b) => a.order - b.order)
  const i = photos[index] ? index : 0
  // 사진이 없는 앨범에서는 중앙 칸과 Home/End가 이웃 앨범으로 새지 않게 이웃을 끊는다.
  const previous = photos.length && prev?.photos.length ? prev : undefined,
    following = photos.length && next?.photos.length ? next : undefined
  const left = i > 0 || !!previous,
    right = i + 1 < photos.length || !!following
  function step(delta: number) {
    if (confirming || deleting) return
    const dest = i + delta
    // 누른 화살표가 비활성화되기 전에 다음 포커스를 정한다.
    if (
      (dest === 0 && !previous) ||
      (dest === photos.length - 1 && !following)
    ) {
      strip.current
        ?.querySelectorAll('button')
        [dest]?.focus({ preventScroll: true })
    }
    if (dest < 0 && previous) onMove?.(previous.id, previous.photos.length - 1)
    else if (dest >= photos.length && following) onMove?.(following.id, 0)
    else if (photos[dest]) onMove?.(album.id, dest)
  }
  const { dialog, stage, gesture, close } = usePhotoMotion(
    album.id,
    i,
    photos[i]?.id,
    left && !confirming,
    right && !confirming,
    step,
    onBack,
  )
  const strip = useRef<HTMLDivElement>(null)
  const confirmButton = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    if (confirming) confirmButton.current?.focus()
  }, [confirming])
  useLayoutEffect(() => {
    const row = strip.current,
      thumb = row?.children[i] as HTMLElement | undefined
    if (row && thumb)
      row.scrollTo?.({
        left: thumb.offsetLeft - (row.clientWidth - thumb.offsetWidth) / 2,
        behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)')
          .matches
          ? 'instant'
          : 'smooth',
      })
  }, [album.id, i])
  const windowPhotos = [
    ...(previous?.photos.slice(-2) ?? []),
    ...photos,
    ...(following?.photos.slice(0, 2) ?? []),
  ]
  const center = i + Math.min(2, previous?.photos.length ?? 0)
  function dismiss() {
    if (deleting) return
    if (confirming) setConfirm(null)
    else close()
  }
  return (
    <dialog
      ref={dialog}
      className={s.viewer}
      aria-labelledby="album-title"
      onCancel={(e) => {
        e.preventDefault()
        dismiss()
      }}
      onClick={(e) => {
        if (e.target === dialog.current) dismiss()
      }}
      onKeyDown={(e) => {
        if (confirming || deleting) return
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault()
          step(e.key === 'ArrowRight' ? 1 : -1)
        }
        if (e.key === 'Home' || e.key === 'End') {
          e.preventDefault()
          step(e.key === 'Home' ? -i : photos.length - 1 - i)
        }
      }}
    >
      <div className={s.top}>
        <div className={s.caption} key={album.id}>
          <h2 id="album-title">{album.title}</h2>
          <time>{album.eventDate}</time>
        </div>
        {album.canDelete && !confirming && (
          <Button variant="danger" onClick={() => setConfirm(album.id)}>
            앨범 삭제
          </Button>
        )}
        <button
          aria-label="목록으로"
          className={s.close}
          onClick={dismiss}
          disabled={deleting}
        >
          ×
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {confirming && (
        <div className={s.confirm}>
          <p>앨범과 안의 사진이 모두 지워져요. 삭제할까요?</p>
          <Button
            variant="danger"
            onClick={onDelete}
            disabled={deleting}
            ref={confirmButton}
          >
            삭제
          </Button>
          <Button disabled={deleting} onClick={() => setConfirm(null)}>
            취소
          </Button>
        </div>
      )}
      <div className={s.stage} ref={stage} {...gesture}>
        {!photos.length && <p>아직 등록된 사진이 없습니다.</p>}
        {windowPhotos.map(
          (p, k) =>
            Math.abs(k - center) <= 2 && (
              <div
                key={p.id}
                className={s.slide}
                data-id={p.id}
                data-offset={k - center}
              >
                <AlbumImage
                  src={p.url}
                  alt={
                    (k < center - i
                      ? previous?.title
                      : k >= center - i + photos.length
                        ? following?.title
                        : album.title) +
                    ' 사진 ' +
                    (p.order + 1)
                  }
                  fallback={
                    <span>사진 {p.order + 1}을 불러오지 못했습니다.</span>
                  }
                />
              </div>
            ),
        )}
      </div>
      <div className={s.controls}>
        <button
          disabled={!left || confirming}
          aria-label="이전 사진"
          onClick={() => step(-1)}
        >
          ←
        </button>
        <output aria-live="polite">
          {[photos.length ? i + 1 : 0, photos.length]
            .map((n) => String(n).padStart(2, '0'))
            .join('　/　')}
        </output>
        <button
          disabled={!right || confirming}
          aria-label="다음 사진"
          onClick={() => step(1)}
        >
          →
        </button>
      </div>
      <div className={s.strip} ref={strip}>
        {photos.map((p, j) => (
          <button
            key={p.id}
            aria-label={j + 1 + '번째 사진'}
            aria-pressed={j === i}
            disabled={confirming}
            onClick={() => step(j - i)}
          >
            <AlbumImage
              alt=""
              loading="lazy"
              src={p.url}
              fallback={<span>{j + 1}</span>}
            />
          </button>
        ))}
      </div>
      <div className={s.hint}>
        {!confirming &&
          (i === photos.length - 1 && following ? (
            <button onClick={() => step(1)}>
              다음 앨범　{following.title} →
            </button>
          ) : i === 0 && previous ? (
            <button onClick={() => step(-1)}>
              ← 이전 앨범　{previous.title}
            </button>
          ) : null)}
      </div>
    </dialog>
  )
}
