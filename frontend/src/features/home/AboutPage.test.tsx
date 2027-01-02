import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { test, vi, expect } from 'vitest'
import { AboutPage, ContactLink } from './AboutPage'
import { activities, contacts, intro, join } from './clubIntro'

const auth = vi.hoisted(() => ({
  session: null as object | null,
  restoring: false,
}))
vi.mock('../../lib/useAuth', () => ({ useAuth: () => auth }))

function renderAbout() {
  return render(
    <MemoryRouter>
      <AboutPage />
    </MemoryRouter>,
  )
}
test('하단 홈 링크에 홈과 같은 워드마크만 표시한다', () => {
  const { container } = renderAbout()
  const footer = within(container.querySelector('footer')!)
  const link = footer.getByRole('link', { name: 'HacKHU 첫 화면으로' })
  expect(link.getAttribute('href')).toBe('/')
  expect(link.querySelector('img')?.getAttribute('src')).toBe('/hackhu.svg')
  expect(link.textContent).toBe('')
})

test('공개 이메일을 기본으로 펼치고 표시 주소와 메일 링크에 같은 값을 쓴다', () => {
  const address = contacts.find((contact) => contact.kind === 'email')?.address
  expect(address).toBeTruthy()
  renderAbout()
  const link = screen.getByRole('link', { name: address })
  expect(link.textContent).toBe(address)
  expect(link.getAttribute('href')).toBe('mailto:' + address)
  expect(link.closest('details')?.open).toBe(true)
})

test.each([
  'javascript:alert(1)',
  'http://example.com',
  '//example.com',
  'https://',
  'https:///missing-host',
  'https://invalid host',
  'https://example.com:invalid',
])('외부 주소 %s는 링크 없이 글자로만 보인다', (address) => {
  render(<ContactLink kind="link" address={address} />)
  expect(screen.getByText(address)).toBeDefined()
  expect(screen.queryByRole('link')).toBeNull()
})

test('HTTPS 연락처는 원래 창과 참조 주소를 넘기지 않고 새 탭에서 연다', () => {
  const address = 'https://example.com/club'
  render(<ContactLink kind="link" address={address} />)
  const link = screen.getByRole('link', { name: address })
  expect(link.getAttribute('href')).toBe(address)
  expect(link.getAttribute('target')).toBe('_blank')
  expect(link.getAttribute('rel')).toBe('noopener noreferrer')
})

test.each([
  'javascript:alert(1)',
  'qa@example..test',
  'qa@-example.test',
  'qa@example-.test',
  'qa..club@example.test',
  'qa@example.test?subject=test',
])('잘못된 이메일 %s는 글자로만 보인다', (address) => {
  render(<ContactLink kind="email" address={address} />)
  expect(screen.getByText(address)).toBeDefined()
  expect(screen.queryByRole('link')).toBeNull()
})

test('공개 소개 문구와 모든 연락처에 개인 휴대전화 번호가 없다', () => {
  const hasMobile = (text: string) =>
    /(?:0|\+820?)1[016789]\d{7,8}/.test(text.replace(/[\s().-]/g, ''))
  for (const sample of [
    '01000000000',
    '011-000-0000',
    '+82 10 0000 0000',
    '(010) 0000-0000',
    '010 . 0000 . 0000',
    '+82 (0)10 0000 0000',
  ]) {
    expect(hasMobile(sample)).toBe(true)
  }
  expect(hasMobile(JSON.stringify({ intro, activities, join, contacts }))).toBe(
    false,
  )
  const { container } = renderAbout()
  expect(hasMobile(container.textContent)).toBe(false)
})

test('활동을 키보드로 바꾸면 활동 설명이 바뀐다', () => {
  renderAbout()
  const panel = within(screen.getByRole('group', { name: '활동 선택' }))
  const active = panel.getByRole('button', { pressed: true })
  expect(active.textContent).toBe('기초 스터디')
  expect(screen.queryByText(/매주|정기 스터디|디버거|나란히 놓고/)).toBeNull()
  fireEvent.keyDown(active, { key: 'ArrowRight' })
  const repo = screen.getByRole('link', { name: /GitHub에서 코드 보기/ })
  expect(repo.getAttribute('href')).toBe(
    'https://github.com/khu-HacKHU/HacKHU-HP',
  )
  expect(repo.getAttribute('rel')).toBe('noopener noreferrer')
  expect(screen.queryByText(/다른 팀원이/)).toBeNull()
  fireEvent.keyDown(panel.getByRole('button', { pressed: true }), {
    key: 'ArrowLeft',
  })
  fireEvent.keyDown(active, {
    key: 'ArrowLeft',
  })
  expect(screen.queryByText(/라이트업|CTF를 엽니다/)).toBeNull()
  expect(panel.getByRole('button', { pressed: true }).textContent).toBe(
    '대학 연합 CTF',
  )
  expect(screen.getByText('5개 대학이 준비하는 HAWSH CTF')).toBeDefined()
  expect(document.activeElement).toBe(
    panel.getByRole('button', { pressed: true }),
  )
})

test('활동 소개에 예시 자료나 미리보기 링크를 표시하지 않는다', () => {
  const { container } = renderAbout()
  expect(screen.queryByRole('region', { name: '활동 관련 자료' })).toBeNull()
  expect(screen.queryByText('공개 자료 미리보기')).toBeNull()
  expect(container.querySelector('a[href^="/about-guides/"]')).toBeNull()
})

test('수상 정보가 없으면 예시 수상 내역이나 참가 순위를 표시하지 않는다', () => {
  renderAbout()
  expect(screen.queryByRole('region', { name: '해쿠의 기록' })).toBeNull()
  expect(screen.queryByText('예시')).toBeNull()
})
test.each([
  [false, false, true],
  [true, false, false],
  [false, true, false],
])(
  '로그인 %s, 복구 중 %s일 때 가입 링크 표시 여부',
  (member, restoring, visible) => {
    auth.session = member ? {} : null
    auth.restoring = restoring
    const { container } = renderAbout()
    expect(Boolean(container.querySelector('a[href="/signup"]'))).toBe(visible)
    expect(container.querySelector('a[href="/gallery"]')).toBeTruthy()
    expect(container.querySelector('a[href="/notice"]')).toBeTruthy()
  },
)
