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
async function upload(files: File[]) {
  if (!files.length) return []
  const specs = files.map(fileSpec)
  const { uploads } = await request<{
    uploads: { uploadUrl: string; uploadId: string }[]
  }>(path('ARCHIVE') + '/upload-urls', {
    method: 'POST',
    body: { files: specs },
  })
  if (uploads.length !== files.length)
    throw new Error('파일 수를 확인해 주세요.')
  for (const [i, file] of files.entries()) {
    const result = await fetch(storageUrl(uploads[i].uploadUrl), {
      method: 'PUT',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      headers: { 'Content-Type': specs[i].contentType },
      body: file,
    })
    if (!result.ok)
      throw new Error('첨부를 올리지 못했습니다. 다시 시도해 주세요.')
  }
  return uploads.map((u) => u.uploadId)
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
export async function write(
  board: Section,
  id: number | undefined,
  post: { title: string; content: string },
  options: string[],
  files: File[],
  attachmentIds: number[],
) {
  if (board === 'FREE' && !id && options.length)
    return request(base + 'FREE/polls', {
      method: 'POST',
      body: { post, options },
    })
  const body =
    board === 'ARCHIVE'
      ? {
          ...post,
          uploadIds: await upload(files),
          ...(id ? { attachmentIds } : {}),
        }
      : post
  return request(path(board) + (id ? '/' + id : ''), {
    method: id ? 'PUT' : 'POST',
    body,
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
