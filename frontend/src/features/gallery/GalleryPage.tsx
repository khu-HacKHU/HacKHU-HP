import '../../styles/gallery-view.css'
import { useSearchParams } from 'react-router'
import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { AuthContext } from '../../lib/authContext'
import { Button } from '../../components/Button'
import { BoardHeader } from '../../components/BoardHeader'
import board from '../../components/BoardShell.module.css'
import { AlbumDetailView } from './AlbumDetailView'
import { AlbumList } from './AlbumList'
import { AlbumEditor } from './AlbumEditor'
import { ApiError, deleteAlbum, fetchAlbum, fetchAlbums } from './api'
import s from './gallery.module.css'
import type { AlbumDetail, AlbumSummary } from './types'

// 서명 URL의 1시간 만료 전에 목록과 미리 읽은 상세를 함께 갱신한다.
const REFRESH_MS = 55 * 60 * 1000

export function GalleryPage() {
  const auth = useContext(AuthContext)
  const user = auth?.session?.user
  // 복구가 끝난 세션으로 한 번만 마운트해야 guest 키로 목록을 두 번 받지 않는다.
  if (auth?.restoring) return null
  return (
    <Gallery
      key={user ? user.id + user.role : 'guest'}
      canUpload={!!user && user.role !== 'PENDING'}
    />
  )
}

function Gallery({ canUpload }: { canUpload: boolean }) {
  const [albums, setAlbums] = useState<AlbumSummary[]>([])
  const [details, setDetails] = useState<Record<number, AlbumDetail>>({})
  const [error, warn] = useState('')
  const [listError, failList] = useState(false)
  const [loading, load] = useState(true)
  const [revision, refresh] = useState(0)
  const [deleting, setDeleting] = useState(false)
  const [editing, edit] = useState(false)
  const [query, search] = useState('')
  const [year, filter] = useState('전체')
  const [flat, view] = useState(false)
  const [params, setParams] = useSearchParams()
  const raw = params.get('album') ?? ''
  const [seen, see] = useState(raw)
  // 라우터의 비동기 주소 전환 중에도 연속 키 입력은 직전 사진에서 이어진다.
  const [position, setPosition] = useState<{
    id: number
    index: number
  } | null>(null)
  // 주소의 앨범이 다른 값으로 바뀌면(뒤로 가기, 같은 화면의 링크) 이어 가던 위치를 버린다.
  if (seen !== raw) {
    see(raw)
    if (position && String(position.id) !== raw) setPosition(null)
  }
  const id =
    /^[1-9]\d*$/.test(raw) && Number.isSafeInteger(+raw)
      ? (position?.id ?? +raw)
      : 0
  const selected = details[id]
  const index = position?.index ?? (Number(params.get('photo')) || 0)
  const requests = useRef(new Map<number, Promise<AlbumDetail>>())
  const removed = useRef(new Set<number>())
  const container = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let deadline = Date.now() + REFRESH_MS
    let timer: number
    function renew() {
      window.clearTimeout(timer)
      if (document.hidden) return
      if (Date.now() >= deadline) {
        deadline = Date.now() + REFRESH_MS
        requests.current.clear()
        refresh((n) => n + 1)
      }
      timer = window.setTimeout(renew, deadline - Date.now())
    }
    renew()
    document.addEventListener('visibilitychange', renew)
    window.addEventListener('focus', renew)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', renew)
      window.removeEventListener('focus', renew)
    }
  }, [])

  useEffect(() => {
    let active = true
    async function list() {
      const rows: AlbumSummary[] = []
      for (let i = 0; active; i++) {
        const page = await fetchAlbums(i)
        rows.push(...page.content)
        if (i + 1 >= page.totalPages || !page.content.length) break
      }
      if (active) {
        setAlbums(rows.filter((row) => !removed.current.has(row.id)))
        failList(false)
        load(false)
      }
    }
    list().catch(() => {
      if (active) {
        failList(true)
        load(false)
      }
    })
    return () => {
      active = false
    }
  }, [revision])

  const request = useCallback((albumId: number) => {
    const pending = requests.current.get(albumId)
    if (pending) return pending
    const req = fetchAlbum(albumId)
      .then((a) => {
        const result = {
          ...a,
          photos: [...a.photos].sort((x, y) => x.order - y.order),
        }
        if (requests.current.get(albumId) === req)
          setDetails((old) => ({ ...old, [albumId]: result }))
        return result
      })
      .catch((e) => {
        if (requests.current.get(albumId) === req)
          requests.current.delete(albumId)
        throw e
      })
    requests.current.set(albumId, req)
    return req
  }, [])
  const preview = useCallback(
    (albumId: number) => {
      void request(albumId).catch(() => {
        /* 열 때 재시도한다. */
      })
    },
    [request],
  )
  const years = ['전체', ...new Set(albums.map((a) => a.eventDate.slice(0, 4)))]
  const visible = useMemo(
    () =>
      albums.filter(
        (a) =>
          (year === '전체' || a.eventDate.startsWith(year)) &&
          a.title.toLowerCase().includes(query.trim().toLowerCase()),
      ),
    [albums, year, query],
  )
  const pos = visible.findIndex((a) => a.id === id)
  const prev = visible[pos - 1],
    next = pos >= 0 ? visible[pos + 1] : undefined
  useEffect(() => {
    if (!id || removed.current.has(id)) return
    let active = true
    request(id).catch((e: unknown) => {
      if (!active) return
      warn(
        e instanceof ApiError && e.code === 'GALLERY_ALBUM_NOT_FOUND'
          ? '앨범을 찾을 수 없어요.'
          : '앨범을 불러오지 못했어요.',
      )
      setParams({}, { replace: true })
    })
    if (prev) preview(prev.id)
    if (next) preview(next.id)
    return () => {
      active = false
    }
  }, [id, request, prev, next, preview, setParams, revision])

  function open(albumId: number, i = 0) {
    if (deleting) return
    setPosition({ id: albumId, index: i })
    warn('')
    setParams(
      { album: String(albumId), ...(i ? { photo: String(i) } : {}) },
      { replace: !!id },
    )
  }
  function back() {
    warn('')
    setParams({}, { replace: true })
  }
  function drop() {
    removed.current.add(id)
    setAlbums((old) => old.filter((a) => a.id !== id))
    requests.current.delete(id)
    setDetails((old) => {
      const copy = { ...old }
      delete copy[id]
      return copy
    })
    if (visible.length === 1) filter('전체')
    setParams({}, { replace: true })
  }
  async function remove() {
    if (!selected || deleting) return
    setDeleting(true)
    warn('')
    try {
      await deleteAlbum(id)
      drop()
    } catch (e) {
      const code = e instanceof ApiError ? e.code : ''
      if (code === 'GALLERY_ALBUM_NOT_FOUND') {
        warn('이미 삭제된 앨범이에요.')
        drop()
      } else if (code === 'GALLERY_FORBIDDEN' || code === 'FORBIDDEN')
        warn('이 앨범을 지울 권한이 없어요.')
      else if (code === 'UNAUTHORIZED')
        warn('로그인이 풀렸어요. 다시 로그인한 뒤 지워 주세요.')
      else warn('앨범을 삭제하지 못했어요.')
    } finally {
      setDeleting(false)
    }
  }
  function reload() {
    failList(false)
    load(true)
    refresh((n) => n + 1)
  }
  function switchView(value: boolean) {
    if (flat === value) return
    const root = container.current
    if (
      !root ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      view(value)
      return
    }
    const before = new Map(
      Array.from(root.querySelectorAll<HTMLElement>('[data-origin]')).map(
        (el) => [
          el.dataset.origin,
          el.querySelector('[data-photo]')?.getBoundingClientRect(),
        ],
      ),
    )
    view(value)
    window.requestAnimationFrame?.(() => {
      root.querySelectorAll<HTMLElement>('[data-origin]').forEach((el) => {
        const a = before.get(el.dataset.origin),
          cover = el.querySelector<HTMLElement>('[data-photo]')
        if (!a || !cover) return
        const b = cover.getBoundingClientRect()
        if (!a.width || !b.width) return
        cover.animate?.(
          [
            {
              transformOrigin: '0 0',
              transform:
                'translate(' +
                (a.x - b.x) +
                'px,' +
                (a.y - b.y) +
                'px) scale(' +
                a.width / b.width +
                ')',
            },
            { transformOrigin: '0 0', transform: 'none' },
          ],
          { duration: 510, easing: 'cubic-bezier(.2,.8,.19,1)' },
        )
        if (value) {
          el.querySelectorAll<HTMLElement>(
            '[data-index]:not([data-index="0"])',
          ).forEach((tile) => {
            tile.animate?.(
              [
                { opacity: 0, transform: 'translateY(14px)' },
                { opacity: 1, transform: 'none' },
              ],
              { duration: 350, delay: 145, fill: 'backwards' },
            )
          })
        }
      })
    })
  }
  return (
    <div className={s.page} ref={container}>
      <div className={board.root + ' ' + board.noticeHeader}>
        <BoardHeader
          title="활동 사진"
          query={query}
          placeholder="앨범 제목 검색"
          onSearch={search}
          action={
            canUpload
              ? { label: '사진 올리기', open: () => edit(true) }
              : undefined
          }
        />
        {editing && canUpload && (
          <AlbumEditor
            close={() => edit(false)}
            done={() => {
              edit(false)
              filter('전체')
              view(false)
              search('')
              reload()
            }}
          />
        )}
      </div>
      <div className={s.tools}>
        <div className={s.years}>
          {years.map((y) => (
            <button key={y} aria-pressed={year === y} onClick={() => filter(y)}>
              {y}
            </button>
          ))}
        </div>
        <div className={s.views}>
          <button aria-pressed={!flat} onClick={() => switchView(false)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M2 7h20v14H2zM5 3h14" />
            </svg>
            앨범
          </button>
          <button aria-pressed={flat} onClick={() => switchView(true)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z" />
            </svg>
            사진
          </button>
        </div>
      </div>
      {!selected && error && <p role="alert">{error}</p>}
      {listError ? (
        <>
          <p role="alert">앨범 목록을 불러오지 못했어요.</p>
          <Button onClick={reload}>다시 시도</Button>
        </>
      ) : loading ? (
        <p className={s.empty}>불러오는 중...</p>
      ) : !visible.length && query ? (
        <p className={s.empty}>일치하는 앨범이 없습니다.</p>
      ) : (
        <AlbumList
          albums={visible}
          details={details}
          preview={preview}
          onSelect={open}
          disabled={!!id && !selected}
          flat={flat}
        />
      )}
      {!!id && !selected && (
        <p className={s.empty} role="status">
          앨범을 불러오는 중...
        </p>
      )}
      {selected && (
        <AlbumDetailView
          album={selected}
          index={index}
          prev={prev && details[prev.id]}
          next={next && details[next.id]}
          onMove={open}
          onBack={back}
          onDelete={remove}
          deleting={deleting}
          error={error}
        />
      )}
    </div>
  )
}
