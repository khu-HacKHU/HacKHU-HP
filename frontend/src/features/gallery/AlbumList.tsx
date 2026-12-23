import { useEffect, useRef } from 'react'
import { AlbumImage } from '../../components/AlbumImage'
import type { AlbumSummary, AlbumDetail } from './types'
import { AlbumCard } from './AlbumCard'
import s from './gallery.module.css'
type Props = {
  albums: AlbumSummary[]
  details?: Record<number, AlbumDetail>
  flat?: boolean
  preview?: (id: number) => void
  onSelect: (id: number, index?: number) => void
  disabled?: boolean
}
export function AlbumList({
  albums,
  details = {},
  flat = false,
  preview,
  onSelect,
  disabled,
}: Props) {
  const list = useRef<HTMLUListElement>(null)
  useEffect(() => {
    if (!preview || !list.current) return
    const targets = list.current.querySelectorAll<HTMLElement>('[data-origin]')
    if (typeof IntersectionObserver === 'undefined') {
      targets.forEach((el, i) => {
        if (albums[i].photoCount > 1) preview(Number(el.dataset.origin))
      })
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries)
          if (e.isIntersecting) {
            preview(
              Number(
                e.target.closest<HTMLElement>('[data-origin]')?.dataset.origin,
              ),
            )
            observer.unobserve(e.target)
          }
      },
      { rootMargin: '220px' },
    )
    targets.forEach((el, i) => {
      // flat의 li는 display: contents라 박스가 없어 교차가 잡히지 않는다
      if (albums[i].photoCount > 1)
        observer.observe(flat ? (el.firstElementChild ?? el) : el)
    })
    return () => observer.disconnect()
  }, [albums, flat, preview])
  if (!albums.length)
    return <p className={s.empty}>아직 올라온 앨범이 없어요.</p>
  return (
    <ul ref={list} className={flat ? s.flat : s.grid}>
      {albums.map((a) =>
        flat ? (
          <li key={a.id} data-origin={a.id}>
            {(details[a.id]?.photos.length
              ? details[a.id].photos
              : [{ id: 0, url: a.coverPhotoUrl }]
            ).map((p, i) => (
              <button
                key={p.id}
                aria-haspopup="dialog"
                disabled={disabled}
                className={s.tile}
                data-index={i}
                data-photo=""
                onClick={() => onSelect(a.id, i)}
              >
                <AlbumImage
                  src={p.url}
                  alt={a.title + ' ' + (i + 1) + '번째 사진'}
                  loading="lazy"
                  fallback={<span>{a.title} 열기</span>}
                />
              </button>
            ))}
          </li>
        ) : (
          <AlbumCard
            key={a.id}
            album={a}
            detail={details[a.id]}
            onSelect={onSelect}
            disabled={disabled}
          />
        ),
      )}
    </ul>
  )
}
