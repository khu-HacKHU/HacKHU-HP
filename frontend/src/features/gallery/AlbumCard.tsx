import s from './gallery.module.css'
import type { AlbumSummary } from './types'

// 이 컴포넌트가 받는 props의 모양
type AlbumCardProps = {
  album: AlbumSummary
  onSelect: (id: number) => void
  disabled?: boolean //다른 앨범을 불러오는 중이면 누를 수 없게 한다
}

// 목록의 앨범 하나: 대표 사진, 제목, 활동 날짜
export function AlbumCard({
  album,
  onSelect,
  disabled = false,
}: AlbumCardProps) {
  return (
    <li>
      <button
        type="button"
        className={s.albumCard}
        onClick={() => onSelect(album.id)}
        disabled={disabled}
      >
        <img src={album.coverPhotoUrl} alt={`${album.title} 대표 사진`} />
        <strong>{album.title}</strong>
        <p className={s.albumCardMeta}>
          <time dateTime={album.eventDate}>{album.eventDate}</time>
          <span>사진 {album.photoCount}장</span>
        </p>
      </button>
    </li>
  )
}
