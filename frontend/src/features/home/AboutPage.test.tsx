import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { test, vi, expect } from 'vitest'
import { AboutPage, ContactLink } from './AboutPage'
import { activities, contacts, intro, join } from './clubIntro'
import { GuideLibrary } from './GuideLibrary'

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

test('활동을 키보드로 바꾸면 설명과 공개 자료가 같이 바뀐다', () => {
  renderAbout()
  const panel = within(screen.getByRole('group', { name: '활동 선택' }))
  const active = panel.getByRole('button', { pressed: true })
  expect(active.textContent).toBe('포너블 스터디')
  fireEvent.keyDown(active, { key: 'ArrowLeft' })
  expect(panel.getByRole('button', { pressed: true }).textContent).toBe(
    '대학 연합 CTF',
  )
  expect(screen.getByText('대회가 끝나고 남는 것')).toBeDefined()
  expect(
    screen.getByRole('button', { name: /^CTF 팀 운영\s+핸드북$/ }),
  ).toBeDefined()
  expect(
    screen.queryByRole('button', { name: /^메모리와\s+스택 프레임$/ }),
  ).toBeNull()
})
test('수상 정보가 없으면 예시 수상 내역이나 참가 순위를 표시하지 않는다', () => {
  renderAbout()
  expect(screen.queryByRole('region', { name: '해쿠의 기록' })).toBeNull()
  expect(screen.queryByText('예시')).toBeNull()
  expect(screen.getByText(/자료게시판으로 이동/).getAttribute('href')).toBe(
    '/archive',
  )
  expect(screen.getByText('공개 자료 미리보기')).toBeDefined()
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

test('자료 쪽을 넘기면 누른 버튼 대신 반대쪽 버튼이, PDF 링크는 그대로 포커스를 가진다', () => {
  HTMLDialogElement.prototype.showModal ??= function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close ??= function () {
    this.open = false
  }
  render(
    <MemoryRouter>
      <GuideLibrary initial={0} onClose={() => {}} />
    </MemoryRouter>,
  )
  const next = screen.getByRole('button', { name: '다음 쪽' })
  next.focus()
  fireEvent.click(next)
  const previous = screen.getByRole('button', { name: '이전 쪽' })
  expect(document.activeElement).toBe(previous)

  const pdf = screen.getByRole('link', { name: /PDF 받기/ })
  pdf.focus()
  fireEvent.keyDown(pdf, { key: 'ArrowLeft' })
  expect(screen.getByText('1 / 2')).toBeDefined()
  expect(document.activeElement).toBe(pdf)
})
