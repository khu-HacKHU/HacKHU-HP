import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { ConfirmModal } from './ConfirmModal'

const baseProps = {
  title: '공지 삭제',
  message: '정말 삭제하시겠어요?',
  confirmLabel: '삭제',
  cancelLabel: '취소',
}

function renderModal(
  props: Partial<React.ComponentProps<typeof ConfirmModal>>,
) {
  return render(
    <ConfirmModal
      {...baseProps}
      open
      onConfirm={vi.fn()}
      onCancel={vi.fn()}
      {...props}
    />,
  )
}

test('open이 false면 아무것도 보이지 않는다', () => {
  renderModal({ open: false })
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('open이 true면 제목과 메시지가 보인다', () => {
  renderModal({})
  expect(screen.getByRole('dialog')).toBeTruthy()
  expect(screen.getByText('정말 삭제하시겠어요?')).toBeTruthy()
})

test('삭제 버튼을 누르면 onConfirm이 호출된다', () => {
  const onConfirm = vi.fn()
  renderModal({ onConfirm })
  fireEvent.click(screen.getByRole('button', { name: '삭제' }))
  expect(onConfirm).toHaveBeenCalledTimes(1)
})

test('취소 버튼을 누르면 onCancel이 호출된다', () => {
  const onCancel = vi.fn()
  renderModal({ onCancel })
  fireEvent.click(screen.getByRole('button', { name: '취소' }))
  expect(onCancel).toHaveBeenCalledTimes(1)
})

test('뒤 배경을 누르면 onCancel이 호출된다', () => {
  const onCancel = vi.fn()
  renderModal({ onCancel })
  // 창 안을 누르면 닫히지 않아야 한다.
  fireEvent.mouseDown(screen.getByRole('dialog'))
  expect(onCancel).not.toHaveBeenCalled()

  fireEvent.mouseDown(screen.getByRole('dialog').parentElement!)
  expect(onCancel).toHaveBeenCalledTimes(1)
})

test('창 안에서 누르고 뒤 배경에서 떼면 닫히지 않는다', () => {
  const onCancel = vi.fn()
  renderModal({ onCancel })
  const dialog = screen.getByRole('dialog')
  const overlay = dialog.parentElement!

  // 글자를 드래그로 고르다 창 밖에서 손을 떼는 경우다. click은 두 요소의 공통 조상인
  // 배경에서 일어나므로, click으로 닫으면 여기서 닫혀 버린다.
  fireEvent.mouseDown(dialog)
  fireEvent.mouseUp(overlay)
  fireEvent.click(overlay)
  expect(onCancel).not.toHaveBeenCalled()
})

test('열려 있을 때 Escape를 누르면 onCancel이 호출된다', () => {
  const onCancel = vi.fn()
  renderModal({ onCancel })
  fireEvent.keyDown(window, { key: 'Escape' })
  expect(onCancel).toHaveBeenCalledTimes(1)
})

test('닫힌 뒤 Escape를 눌러도 onCancel이 호출되지 않는다', () => {
  const onCancel = vi.fn()
  const { rerender } = renderModal({ onCancel })

  rerender(
    <ConfirmModal
      {...baseProps}
      open={false}
      onConfirm={vi.fn()}
      onCancel={onCancel}
    />,
  )

  // 리스너를 지우지 않으면 여기서 불린다. 정리(cleanup)를 확인하는 케이스다.
  fireEvent.keyDown(window, { key: 'Escape' })
  expect(onCancel).not.toHaveBeenCalled()
})

test('열리면 포커스가 창 안의 취소 버튼으로 간다', () => {
  renderModal({})
  expect(document.activeElement).toBe(
    screen.getByRole('button', { name: '취소' }),
  )
})

test('Tab이 창 밖으로 나가지 않는다', () => {
  renderModal({})
  const cancel = screen.getByRole('button', { name: '취소' })
  const confirm = screen.getByRole('button', { name: '삭제' })

  // 마지막 요소에서 Tab을 누르면 처음으로 돌아온다.
  confirm.focus()
  fireEvent.keyDown(window, { key: 'Tab' })
  expect(document.activeElement).toBe(cancel)

  // 처음 요소에서 Shift+Tab을 누르면 마지막으로 간다.
  fireEvent.keyDown(window, { key: 'Tab', shiftKey: true })
  expect(document.activeElement).toBe(confirm)
})

test('닫히면 열기 전에 포커스가 있던 곳으로 돌아간다', () => {
  render(<button type="button">삭제하기</button>)
  const opener = screen.getByRole('button', { name: '삭제하기' })
  opener.focus()

  const { rerender } = renderModal({})
  expect(document.activeElement).not.toBe(opener)

  rerender(
    <ConfirmModal
      {...baseProps}
      open={false}
      onConfirm={vi.fn()}
      onCancel={vi.fn()}
    />,
  )
  expect(document.activeElement).toBe(opener)
})
