import { useLayoutEffect, useRef, type ReactNode } from 'react'
import s from './BoardShell.module.css'

export function Modal({
  label,
  close,
  children,
  busy = false,
}: {
  label: string
  close: () => void
  children: ReactNode
  busy?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
      onClick={(e) => {
        if (e.target === ref.current && !busy) close()
      }}
    >
      <button className={s.x} aria-label="닫기" disabled={busy} onClick={close}>
        ×
      </button>
      {children}
    </dialog>
  )
}
