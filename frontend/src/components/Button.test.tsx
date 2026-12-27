import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, test, vi } from 'vitest'
import { Button } from './Button'

test('일반 동작은 폼을 제출하지 않고 비활성 동작은 실행되지 않는다', () => {
  const submit = vi.fn((event: React.FormEvent) => event.preventDefault())
  const remove = vi.fn()
  render(
    <form onSubmit={submit}>
      <Button>취소</Button>
      <Button variant="danger" disabled onClick={remove}>
        삭제
      </Button>
      <Button variant="primary" type="submit">
        저장
      </Button>
    </form>,
  )
  fireEvent.click(screen.getByRole('button', { name: '취소' }))
  fireEvent.click(screen.getByRole('button', { name: '삭제' }))
  expect(remove).not.toHaveBeenCalled()
  expect(submit).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: '저장' }))
  expect(submit).toHaveBeenCalledOnce()
})

test('이동은 링크로 렌더링하고 헤더에서 현재 페이지를 표시한다', () => {
  render(
    <MemoryRouter>
      <Button variant="primary" to="/me">
        이동
      </Button>
      <Button variant="text" to="/me">
        내 정보
      </Button>
    </MemoryRouter>,
  )
  const link = screen.getByRole('link', { name: '이동' })
  expect(link.getAttribute('href')).toBe('/me')
  fireEvent.click(link)
  expect(link.getAttribute('aria-current')).toBe('page')
  expect(
    screen.getByRole('link', { name: '내 정보' }).getAttribute('aria-current'),
  ).toBe('page')
})
