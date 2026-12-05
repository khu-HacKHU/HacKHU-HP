/*
 * 삭제 확인 모달 (#33).
 *
 * 위험 버튼은 누른 뒤 한 번 더 확인한다 (UI 디자인 시스템 6-1). 그 확인을 받는 공용 창이다.
 * 두 기능 이상이 쓰므로 src/components/에 둔다 (frontend/AGENTS.md "폴더 구조").
 *
 * 키보드만 쓰는 사람에게도 "한 단계 더"가 실제로 한 단계여야 한다. 그래서 열릴 때 포커스를
 * 창 안으로 옮기고, Tab이 창 밖으로 나가지 않게 가두고, 닫히면 원래 있던 곳으로 돌려준다.
 * aria-modal은 화면 읽기 프로그램에게 뒤 내용을 무시하라고 알릴 뿐 Tab 이동을 막지 않는다.
 */
import { useEffect, useId, useRef } from 'react'
import s from './ConfirmModal.module.css'

type ConfirmModalProps = {
  open: boolean
  title: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = '확인',
  cancelLabel = '취소',
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  const titleId = useId()
  const dialogRef = useRef<HTMLDivElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)

  // 열릴 때 취소 버튼에 포커스를 둔다. 위험한 쪽이 아니라 되돌리는 쪽이 먼저다.
  // 닫히면 열기 전에 포커스가 있던 곳으로 돌려준다.
  useEffect(() => {
    if (!open) return
    const opener = document.activeElement
    cancelRef.current?.focus()
    return () => {
      if (opener instanceof HTMLElement) opener.focus()
    }
  }, [open])

  // Esc로 닫고, Tab이 창 밖으로 나가지 않게 가둔다.
  // open이 false가 되거나 언마운트되면 리스너를 지운다. 안 지우면 닫힌 뒤에도 Esc가 먹는다.
  useEffect(() => {
    if (!open) return

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onCancel()
        return
      }
      if (event.key !== 'Tab') return

      const dialog = dialogRef.current
      if (dialog === null) return
      const focusable = dialog.querySelectorAll<HTMLElement>(
        'button:not([disabled])',
      )
      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const active = document.activeElement

      // 창 밖에 있으면 안으로 데려온다. 끝에서 넘어가면 반대쪽 끝으로 돌린다.
      if (!dialog.contains(active)) {
        event.preventDefault()
        first.focus()
      } else if (event.shiftKey && active === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && active === last) {
        event.preventDefault()
        first.focus()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onCancel])

  if (!open) return null

  return (
    /*
     * 뒤를 눌러도 닫힌다. 키보드에는 Esc가 같은 역할을 하므로 이 요소에 역할을 주지 않는다.
     *
     * click이 아니라 mousedown에서, 그리고 누른 자리가 이 요소 자신일 때만 닫는다.
     * click은 누른 요소와 뗀 요소의 공통 조상에서 일어나므로, 창 안의 글자를 드래그로 고르다
     * 밖에서 손을 떼면 창 안쪽의 stopPropagation으로 막히지 않고 닫혀 버린다.
     */
    <div
      className={s.overlay}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel()
      }}
    >
      <div
        className={s.dialog}
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <h2 className={s.title} id={titleId}>
          {title}
        </h2>
        <p className={s.message}>{message}</p>
        <div className={s.actions}>
          <button
            className={s.button}
            type="button"
            ref={cancelRef}
            onClick={onCancel}
          >
            {cancelLabel}
          </button>
          <button className={s.danger} type="button" onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
