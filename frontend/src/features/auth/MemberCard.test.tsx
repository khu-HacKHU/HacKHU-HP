import { useState } from 'react'
import { render, screen, fireEvent } from '@testing-library/react'
import { it, expect } from 'vitest'
import { MemberCard } from './MemberCard'
function Card({ role }: { role: 'PENDING' | 'MEMBER' }) {
  const [flipped, setFlipped] = useState(false)
  return (
    <MemberCard
      name="테스트"
      role={role}
      flipped={flipped}
      setFlipped={setFlipped}
    />
  )
}
it('승인 대기 회원에게 서명을 표시하지 않는다', () => {
  render(<Card role="PENDING" />)
  expect(screen.queryByAltText('White Hacker')).toBeNull()
})
it('동아리원 서명과 뒷면을 보고 Escape로 복귀한다', () => {
  render(<Card role="MEMBER" />)
  expect(screen.getByAltText('White Hacker')).toBeTruthy()
  fireEvent.click(screen.getByText('회원증 뒷면 보기'))
  fireEvent.keyDown(screen.getByText('회원증 앞면 보기'), { key: 'Escape' })
  expect(screen.getByText('회원증 뒷면 보기')).toBeTruthy()
})
