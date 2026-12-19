import { AlbumImage } from '../../components/AlbumImage'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { NoticePoster } from '../../components/NoticePoster'
import { useAuth } from '../../lib/useAuth'
import { Activities } from './Activities'
import { fetchRecentAlbums } from './api'
import { fetchRecentNotices } from './notices'
import type { RecentAlbum, RecentNotice } from './types'
import s from './HomePage.module.css'

export function HomePage({ revision = 0 }: { revision?: number }) {
  const { session, restoring } = useAuth()
  const visitor = !restoring && session === null

  const [albums, setAlbums] = useState<RecentAlbum[] | null>(null)
  const [albumsFailed, setAlbumsFailed] = useState(false)
  const [notices, setNotices] = useState<RecentNotice[] | null>(null)
  const [noticesFailed, setNoticesFailed] = useState(false)

  // 영역마다 따로 받는다. 하나가 실패해도 나머지는 그대로 보인다 (home/USER-STORIES 1절).
  useEffect(() => {
    let alive = true
    fetchRecentAlbums(4)
      .then((page) => {
        if (alive) setAlbums(page.content)
      })
      .catch(() => {
        if (alive) setAlbumsFailed(true)
      })
    return () => {
      alive = false
    }
  }, [])
  useEffect(() => {
    let alive = true
    fetchRecentNotices()
      .then((list) => {
        if (alive) {
          setNotices(list)
          setNoticesFailed(false)
        }
      })
      .catch(() => {
        if (alive) setNoticesFailed(true)
      })
    return () => {
      alive = false
    }
  }, [revision])

  return (
    <>
      <Activities notices={notices ?? []}>
        <section id="notice" aria-labelledby="notice-title">
          <div className={s.head}>
            <h2 id="notice-title">공지사항</h2>
            <Link to="/notice">
              공지 전체 보기 <span aria-hidden="true">→</span>
            </Link>
          </div>
          <NoticeArea notices={notices} failed={noticesFailed} />
        </section>
      </Activities>
      <section className={s.wrap} id="gallery" aria-labelledby="gallery-title">
        <div className={s.head}>
          <h2 id="gallery-title">활동 사진</h2>
          <Link to="/gallery">
            갤러리 전체 보기 <span aria-hidden="true">→</span>
          </Link>
        </div>
        <AlbumArea albums={albums} failed={albumsFailed} />
      </section>
      <footer className={s.footer}>
        <div className={s.wrap}>
          <h2>동아리원 전용 게시판</h2>
          <p>
            자유게시판과 자료게시판은 가입 후 운영진 승인 시 이용할 수 있습니다.
            홈페이지 회원가입은 동아리 지원과 별개입니다.
          </p>
          <div className={s.links}>
            <Link to="/about">소개 보기</Link>
            {visitor ? (
              <>
                <Link to="/signup">가입하기</Link>
                <Link to="/login">로그인</Link>
              </>
            ) : (
              <Link to="/gallery">활동 사진 보기</Link>
            )}
          </div>
        </div>
      </footer>
    </>
  )
}

function NoticeArea({
  notices,
  failed,
}: {
  notices: RecentNotice[] | null
  failed: boolean
}) {
  if (failed) {
    return (
      <p className={s.warning} role="alert">
        공지를 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요.
      </p>
    )
  }
  if (notices === null) {
    return <p className={s.empty}>공지를 불러오는 중입니다.</p>
  }
  if (notices.length === 0) {
    return <p className={s.empty}>아직 공지가 없습니다.</p>
  }
  return (
    <ul className={s.noticeList}>
      {notices.map((notice) => (
        <li key={notice.id}>
          <NoticePoster items={notices} notice={notice} compact />
        </li>
      ))}
    </ul>
  )
}

function AlbumArea({
  albums,
  failed,
}: {
  albums: RecentAlbum[] | null
  failed: boolean
}) {
  if (failed) {
    return (
      <p className={s.warning} role="alert">
        앨범을 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요.
      </p>
    )
  }
  if (albums === null) {
    return <p className={s.empty}>앨범을 불러오는 중입니다.</p>
  }
  if (albums.length === 0) {
    return <p className={s.empty}>아직 앨범이 없습니다.</p>
  }
  return (
    <ul className={s.albumGrid}>
      {albums.map((album) => (
        <li key={album.id}>
          <Link className={s.albumCard} to={`/gallery?album=${album.id}`}>
            <span className={s.albumFrame}>
              <AlbumImage
                className={s.albumCover}
                src={album.coverPhotoUrl}
                alt={`${album.title} 대표 사진`}
                loading="lazy"
              />
            </span>
            <strong className={s.albumTitle}>{album.title}</strong>
            <span className={s.albumMeta}>
              <time dateTime={album.eventDate}>{album.eventDate}</time>
              <span>사진 {album.photoCount}장</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
