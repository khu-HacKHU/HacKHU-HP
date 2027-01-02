import { ApiError } from '../../lib/api'
import { useReflow } from '../../lib/useReflow'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Art, Icon } from './BoardArt'
import { Manage, Save, type Actions } from './MemberActions'
import { Modal } from '../../components/Modal'
import {
  archiveDetail,
  download,
  reason,
  type ArchiveDetail,
  type Item,
} from './memberApi'
import s from './members.module.css'

const colors = [0, 1, 2, 3, 4, 6, 5]
const shade = (id: number) => colors[id % colors.length]
const number = (id: number) => String(id).padStart(2, '0')
const theme = (title: string) =>
  /세미나|발표|강연/i.test(title)
    ? '세미나'
    : /회고|기록|라이트업|write.?up/i.test(title)
      ? '기록'
      : /ctf|대회/i.test(title)
        ? 'CTF'
        : '스터디'
function Cover({ item }: { item: Item }) {
  return (
    <>
      <Art item={item} />
      <b>{item.title}</b>
      <em>HacKHU　/　{number(item.id)}</em>
    </>
  )
}

function Reader({
  item,
  origin,
  actions,
  close,
}: {
  item: Item
  origin: HTMLElement
  actions: Actions
  close: () => void
}) {
  const [data, set] = useState<ArchiveDetail | null>(null),
    [error, warn] = useState(''),
    [pg, page] = useState(0),
    [retry, again] = useState(0)
  const book = useRef<HTMLDivElement>(null)
  const paragraphs = (data?.content ?? item.content).split(/\n{2,}/)
  const pages = paragraphs.flatMap((t) => t.match(/[\s\S]{1,560}/gu) ?? [])
  const last = pages.length - 1
  const go = (d: number) => page((n) => Math.min(last, Math.max(0, n + d)))
  const closing = useRef(false)
  const touch = useRef<{ x: number; y: number } | null>(null)
  useEffect(() => {
    let live = true
    archiveDetail(item.id)
      .then((v) => {
        if (live) {
          set(v)
          warn('')
        }
      })
      .catch((e) => {
        if (live) warn(reason(e))
      })
    return () => {
      live = false
    }
  }, [item.id, retry])
  useLayoutEffect(() => {
    const el = book.current!
    const frame = requestAnimationFrame(() => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
      const a = origin.getBoundingClientRect(),
        b = el.getBoundingClientRect()
      const from =
        'translate(' +
        (a.left - b.left) +
        'px,' +
        (a.top - b.top) +
        'px) scale(' +
        a.width / b.width +
        ',' +
        a.height / b.height +
        ')'
      el.animate([{ transform: from }, { transform: 'none' }], {
        duration: 480,
        easing: 'cubic-bezier(.19,.8,.25,1)',
      })
    })
    return () => cancelAnimationFrame(frame)
  }, [origin])
  function back() {
    if (closing.current) return
    closing.current = true
    const el = book.current!
    if (
      !origin.isConnected ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      close()
      return
    }
    const a = origin.getBoundingClientRect(),
      b = el.getBoundingClientRect()
    const end =
      'translate(' +
      (a.left - b.left) +
      'px,' +
      (a.top - b.top) +
      'px) scale(' +
      a.width / b.width +
      ',' +
      a.height / b.height +
      ')'
    el.animate([{ transform: 'none' }, { transform: end, opacity: 0.2 }], {
      duration: 325,
      easing: 'ease',
      fill: 'forwards',
    }).onfinish = close
  }
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault()
        page((n) =>
          Math.min(last, Math.max(0, n + (e.key === 'ArrowRight' ? 1 : -1))),
        )
      }
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [last])
  return (
    <Modal label={item.title} close={back}>
      <div
        className={s.reading}
        onTouchStart={(e) => {
          const p = e.touches[0]
          touch.current =
            e.touches.length === 1 ? { x: p.clientX, y: p.clientY } : null
        }}
        onTouchEnd={(e) => {
          const a = touch.current
          touch.current = null
          if (!a) return
          const p = e.changedTouches[0],
            dx = p.clientX - a.x
          if (
            Math.abs(dx) > 52 &&
            Math.abs(dx) > 1.6 * Math.abs(p.clientY - a.y)
          )
            go(dx < 0 ? 1 : -1)
        }}
      >
        <div ref={book} className={s.book} data-cover={shade(item.id)}>
          <Cover item={item} />
        </div>
        <div>
          <div className={s.between}>
            <small>
              {theme(item.title)}　/　{item.name ?? '탈퇴한 부원'}
            </small>
            <Save item={item} actions={actions} />
          </div>
          <h2>{item.title}</h2>
          <p className={s.long} key={pg} aria-live="polite">
            {pages[pg]}
          </p>
          {pages.length > 1 && (
            <div className={s.actions}>
              <button
                aria-label="이전 쪽"
                disabled={pg === 0}
                onClick={() => go(-1)}
              >
                ←
              </button>
              <small>
                {pg + 1} / {pages.length}
              </small>
              <button
                aria-label="다음 쪽"
                disabled={pg >= last}
                onClick={() => go(1)}
              >
                →
              </button>
            </div>
          )}
          {error && (
            <p role="alert">
              {error}
              {!data && (
                <button onClick={() => again((n) => n + 1)}>다시 시도</button>
              )}
            </p>
          )}
          {!data && !error && <small>첨부파일 확인 중…</small>}
          {data?.attachments.map((f) => (
            <button
              key={f.id}
              className={s.attachment}
              onClick={async () => {
                try {
                  warn('')
                  await download(item.id, f)
                } catch (e) {
                  if (
                    e instanceof ApiError &&
                    e.status === 404 &&
                    e.code === 'POST_ATTACHMENT_NOT_FOUND'
                  ) {
                    set(null)
                    page(0)
                    again((n) => n + 1)
                  } else if (
                    e instanceof ApiError &&
                    e.status === 429 &&
                    e.retryAfterSeconds !== null
                  ) {
                    warn(e.retryAfterSeconds + '초 뒤에 다시 시도해 주세요.')
                  } else warn(reason(e))
                }
              }}
            >
              <Icon name="down" />
              {f.fileName} ({Math.ceil(f.size / 1024)} KB)
            </button>
          ))}
          <Manage item={item} actions={actions} />
        </div>
      </div>
    </Modal>
  )
}
export function Library({
  items,
  actions,
  children,
}: {
  items: Item[]
  actions: Actions
  children: React.ReactNode
}) {
  const shelf = useReflow<HTMLDivElement>(
    '[data-id]',
    items.map((n) => n.id).join(','),
  )
  const [spines, view] = useState(false)
  const [current, select] = useState<{
    id: number
    origin: HTMLElement
  } | null>(null)
  const item = current && items.find((n) => n.id === current.id)
  // 새 목록에서 빠진 자료를 이전 본문으로 다시 편집하지 않는다.
  if (current && !item) select(null)
  const library = useRef<HTMLElement>(null)
  const previousOrigin = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    const origin = previousOrigin.current
    previousOrigin.current = current?.origin ?? null
    // 상세와 표지가 함께 사라져 브라우저가 초점을 복원하지 못한 경우만 처리한다.
    if (
      current ||
      !origin ||
      origin.isConnected ||
      document.activeElement !== document.body
    )
      return
    library.current
      ?.closest('[data-member-board]')
      ?.querySelector<HTMLInputElement>('input[type="search"]')
      ?.focus()
  }, [current])
  const start = (item: Item, origin: HTMLElement) =>
    select({ id: item.id, origin })
  return (
    <section ref={library} className={s.library} aria-label="디지털 서가">
      <div className={s.tools}>
        {children}
        <div className={s.switch}>
          <button
            aria-label="표지 보기"
            aria-pressed={!spines}
            onClick={() => view(false)}
          >
            <Icon name="grid" />
            표지
          </button>
          <button
            aria-label="책등 보기"
            aria-pressed={spines}
            onClick={() => view(true)}
          >
            <Icon name="spine" />
            책등
          </button>
        </div>
      </div>
      {spines ? (
        <div className={s.spines}>
          {Array.from({ length: Math.ceil(items.length / 5) }, (_, i) => (
            <div key={i} className={s.pile}>
              {items.slice(i * 5, i * 5 + 5).map((n) => (
                <button
                  key={n.id}
                  data-cover={shade(n.id)}
                  style={{
                    ['--length' as string]: 86 + ((n.id * 7) % 13) + '%',
                    ['--shift' as string]: ((n.id * 5) % 7) - 3 + '%',
                    ['--thick' as string]: 5.8 + (n.id % 4) * 0.6 + 'vw',
                    ['--mobile' as string]: 15 + (n.id % 4) * 1.5 + 'vw',
                  }}
                  onClick={(e) => start(n, e.currentTarget)}
                >
                  <i>{number(n.id)}</i>
                  <b>{n.title}</b>
                  <Art item={n} />
                  <img
                    alt=""
                    src="/hackhu-white.png"
                    className={[0, 2, 4].includes(shade(n.id)) ? s.dark : ''}
                  />
                </button>
              ))}
            </div>
          ))}
        </div>
      ) : (
        <div ref={shelf} className={s.shelves}>
          {items.map((n) => (
            <div key={n.id} data-id={n.id} className={s.slot}>
              <button
                data-cover={shade(n.id)}
                className={s.book}
                onClick={(e) => start(n, e.currentTarget)}
              >
                <Cover item={n} />
              </button>
              <div className={s.caption}>
                <div>
                  <b>{n.name ?? '탈퇴한 부원'}</b>
                  <small>{theme(n.title)}</small>
                </div>
                <Save item={n} actions={actions} />
              </div>
            </div>
          ))}
        </div>
      )}
      {current && item && (
        <Reader
          key={item.id}
          item={item}
          origin={current.origin}
          actions={{
            ...actions,
            edit: (n) => {
              select(null)
              actions.edit(n)
            },
            remove: (n) => {
              select(null)
              actions.remove(n)
            },
          }}
          close={() => select(null)}
        />
      )}
    </section>
  )
}
