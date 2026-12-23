export function storageUrl(value: string) {
  const url = new URL(value)
  if (
    url.protocol === 'https:' ||
    (import.meta.env.DEV &&
      url.protocol === 'http:' &&
      ['localhost', '127.0.0.1'].includes(url.hostname))
  )
    return url.href
  throw new Error('파일 주소를 확인할 수 없습니다.')
}
