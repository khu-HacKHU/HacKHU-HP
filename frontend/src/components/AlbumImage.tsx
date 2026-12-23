import { useState, type ReactNode } from 'react'

type AlbumImageProps = {
  src: string | null
  alt: string
  fallback?: ReactNode
  className?: string
  loading?: 'lazy' | 'eager'
}

export function AlbumImage({
  src,
  alt,
  fallback = null,
  className,
  loading,
}: AlbumImageProps) {
  const [failed, setFailed] = useState<string | null>(null)
  if (!src || src === failed) return fallback
  return (
    <img
      src={src}
      alt={alt}
      className={className}
      loading={loading}
      onError={() => setFailed(src)}
    />
  )
}
