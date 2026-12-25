import { AlbumImage } from '../../components/AlbumImage'
import type { AlbumSummary, AlbumDetail } from './types'
import s from './gallery.module.css'

export function AlbumCard({
  album,
  detail,
  onSelect,
  disabled,
}: {
  album: AlbumSummary
  detail?: AlbumDetail
  onSelect: (id: number) => void
  disabled?: boolean
}) {
  const date = album.eventDate.replaceAll('-', '.')
  return (
    <li>
      <button
        type="button"
        className={s.card}
        aria-haspopup="dialog"
        data-origin={album.id}
        disabled={disabled}
        onPointerMove={(e) => {
          if (
            e.pointerType === 'touch' ||
            window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
          )
            return
          const r = e.currentTarget.getBoundingClientRect()
          e.currentTarget.style.setProperty(
            '--ry',
            ((e.clientX - r.x) / r.width - 0.5) * 7 + 'deg',
          )
          e.currentTarget.style.setProperty(
            '--rx',
            (0.5 - (e.clientY - r.y) / r.height) * 6 + 'deg',
          )
        }}
        onPointerLeave={(e) => {
          e.currentTarget.style.removeProperty('--rx')
          e.currentTarget.style.removeProperty('--ry')
        }}
        onClick={() => onSelect(album.id)}
      >
        <span className={s.stack} data-photo="">
          {detail?.photos
            .slice(1, 3)
            .reverse()
            .map((p) => (
              <span className={s.back} key={p.id}>
                <AlbumImage src={p.url} loading="lazy" alt="" />
              </span>
            ))}
          <span className={s.front}>
            <AlbumImage
              loading="lazy"
              src={album.coverPhotoUrl}
              alt={album.title + ' 대표 사진'}
              fallback={
                <span>
                  {album.coverPhotoUrl
                    ? '대표 사진을 불러오지 못했습니다.'
                    : '대표 사진 없음'}
                </span>
              }
            />
          </span>
        </span>
        <span className={s.meta}>
          <strong>{album.title}</strong>
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <path d="M5 19 19 5M5 5h14v14" />
          </svg>
        </span>
        <span className={s.info}>
          <time dateTime={album.eventDate}>{date}</time>
          <span aria-hidden="true">·</span>
          <span>사진 {album.photoCount}장</span>
        </span>
      </button>
    </li>
  )
}
