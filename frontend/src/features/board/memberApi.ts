import { storageUrl } from '../../lib/storageUrl'
import { request, ApiError } from '../../lib/api'
export type Section = 'FREE' | 'ARCHIVE'
export type Choice = {
  slot: number
  label: string
  count: number
  selected: boolean
}
export type Reply = {
  id: number
  postId: number
  name: string | null
  authorId: number | null
  content: string
  createdAt: string
  editedAt: string | null
  adminEdited: boolean
}
export type Item = {
  id: number
  title: string
  content: string
  createdAt: string
  updatedAt: string
  authorId: number
  name: string | null
  liked: boolean
  saved: boolean
  likes: number
  replies: number
  choices: Choice[]
}
export type Page = {
  content: Item[]
  page: number
  totalElements: number
  totalPages: number
}
export type Attachment = {
  id: number
  fileName: string
  size: number
  contentType: string
}
export type ArchiveDetail = {
  id: number
  title: string
  content: string
  attachments: Attachment[]
}
const base = '/api/v1/member-boards/'
const path = (board: Section) =>
  board === 'FREE' ? '/api/v1/free-posts' : '/api/v1/archive-posts'
export function list(
  board: Section,
  page: number,
  tab: string,
  q: string,
  id?: number,
) {
  const params = new URLSearchParams({ page: String(page), q })
  if (id) params.set('postId', String(id))
  if (tab === '내 글') params.set('mine', 'true')
  else if (tab.startsWith('저장')) params.set('saved', 'true')
  else if (tab !== '전체') params.set('category', tab)
  return request<Page>(base + board + '?' + params)
}
export function mark(
  board: Section,
  id: number,
  kind: 'SAVE' | 'LIKE',
  active: boolean,
) {
  return request<void>(
    base + board + '/' + id + '/marks/' + kind + '?active=' + active,
    { method: 'PUT' },
  )
}
export function vote(id: number, slot: number | null) {
  return request<void>(base + 'FREE/' + id + '/vote', {
    method: 'PUT',
    body: { slot },
  })
}
export const recent = () => request<Reply[]>(base + 'FREE/replies')
const replies = (id: number) => base + 'FREE/' + id + '/replies'
export const fetchReplies = (id: number, after = 0) =>
  request<Reply[]>(replies(id) + '?after=' + after)
export const reply = (id: number, content: string) =>
  request<Reply>(replies(id), { method: 'POST', body: { content } })
export const changeReply = (id: number, rid: number, content?: string) =>
  request<void>(
    replies(id) + '/' + rid,
    content === undefined
      ? { method: 'DELETE' }
      : { method: 'PUT', body: { content } },
  )
export const removePost = (board: Section, id: number) =>
  request<void>(path(board) + '/' + id, { method: 'DELETE' })
export const archiveDetail = (id: number) =>
  request<ArchiveDetail>(path('ARCHIVE') + '/' + id)
export const freeDetail = (id: number) =>
  request<{
    id: number
    title: string
    content: string
    author: { id: number; name: string | null }
    createdAt: string
    updatedAt: string
  }>(path('FREE') + '/' + id)
const formats: Record<string, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
}
export function fileSpec(file: File) {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  if (!Object.hasOwn(formats, ext) || !file.name.includes('.'))
    throw new Error('PDF, DOCX, PPTX, XLSX 파일만 첨부할 수 있습니다.')
  if (!file.size || file.size > 20 * 1024 * 1024)
    throw new Error('비어 있지 않은 20MB 이하 파일을 선택하세요.')
  return { fileName: file.name, size: file.size, contentType: formats[ext] }
}
// 자료게시판은 PUT 주소와 미확정 첨부에 발급 후 10분의 기한을 둔다 (4-2-10).
const UPLOAD_TTL = 10 * 60 * 1000
const expiredMessage = '첨부 유효 시간이 지났습니다. 다시 저장해 주세요.'
export type Uploaded = {
  uploadId: string
  wallDeadline: number
  tickDeadline: number
}

function isValid(entry: Uploaded) {
  // 절전 중에는 performance.now()가 멈출 수 있고 기기 시각은 뒤로 바뀔 수 있다.
  return (
    Date.now() < entry.wallDeadline && performance.now() < entry.tickDeadline
  )
}

export async function upload(
  files: File[],
  uploaded: Map<File, Uploaded>,
  signal: AbortSignal,
) {
  function validId(file: File) {
    const entry = uploaded.get(file)
    return entry && isValid(entry) ? entry.uploadId : undefined
  }
  const pending = files.filter((file) => !validId(file))
  if (pending.length) await putFiles(pending, uploaded, signal)
  return files.map((file) => {
    const id = validId(file)
    // 다른 파일을 전송하는 사이에 만료된 ID를 보내면 전체가 폐기된다.
    if (!id) throw new Error(expiredMessage)
    return id
  })
}

async function putFiles(
  files: File[],
  uploaded: Map<File, Uploaded>,
  signal: AbortSignal,
) {
  const specs = files.map(fileSpec)
  // 발급 응답이 지연되거나 파일을 전송하는 시간도 기한에 포함한다.
  const wallStart = Date.now()
  const tickStart = performance.now()
  let serverTime = NaN
  const { uploads } = await request<{
    uploads: { uploadUrl: string; uploadId: string; expiresAt: string }[]
  }>(path('ARCHIVE') + '/upload-urls', {
    method: 'POST',
    body: { files: specs },
    signal,
    onResponseDate: (date) => {
      serverTime = Date.parse(date ?? '')
    },
  })
  if (uploads.length !== files.length)
    throw new Error('파일 수를 확인해 주세요.')
  for (const [i, file] of files.entries()) {
    signal.throwIfAborted()
    const { uploadUrl, uploadId, expiresAt } = uploads[i]
    const expiry = Date.parse(expiresAt)
    if (!Number.isFinite(expiry))
      throw new Error('첨부 만료 시각을 확인할 수 없습니다.')
    const remaining = Number.isFinite(serverTime)
      ? Math.min(UPLOAD_TTL, expiry - serverTime)
      : UPLOAD_TTL
    const entry = {
      uploadId,
      wallDeadline: wallStart + remaining,
      tickDeadline: tickStart + remaining,
    }
    if (!isValid(entry)) throw new Error(expiredMessage)
    const result = await fetch(storageUrl(uploadUrl), {
      method: 'PUT',
      signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      headers: { 'Content-Type': specs[i].contentType },
      body: file,
    })
    if (!result.ok)
      throw new Error('첨부를 올리지 못했습니다. 다시 시도해 주세요.')
    uploaded.set(file, entry)
  }
}
export async function download(id: number, file: Attachment) {
  const { downloadUrl } = await request<{ downloadUrl: string }>(
    path('ARCHIVE') + '/' + id + '/attachments/' + file.id + '/download-url',
    { method: 'POST' },
  )
  const a = document.createElement('a')
  a.href = storageUrl(downloadUrl)
  a.rel = 'noreferrer'
  a.download = file.fileName
  a.click()
}
export function write(
  board: Section,
  id: number | undefined,
  post: { title: string; content: string },
  options: string[],
  uploadIds: string[],
  attachmentIds: number[],
  signal: AbortSignal,
) {
  if (board === 'FREE' && !id && options.length)
    return request(base + 'FREE/polls', {
      method: 'POST',
      body: { post, options },
      signal,
    })
  const body =
    board === 'ARCHIVE'
      ? {
          ...post,
          uploadIds,
          ...(id ? { attachmentIds } : {}),
        }
      : post
  return request(path(board) + (id ? '/' + id : ''), {
    method: id ? 'PUT' : 'POST',
    body,
    signal,
  })
}
export function reason(e: unknown) {
  if (e instanceof ApiError)
    return (
      e.fieldErrors[0]?.reason || e.message || '요청을 처리하지 못했습니다.'
    )
  return e instanceof Error && !(e instanceof TypeError)
    ? e.message
    : '연결 상태를 확인하고 다시 시도해 주세요.'
}
