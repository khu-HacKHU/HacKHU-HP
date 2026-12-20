/*
 * 경로 정의를 한곳에 모은다 (frontend/AGENTS.md "라우팅").
 *
 * 헤더 메뉴(디자인 시스템 7절)가 가리키는 경로는 모두 여기 있어야 한다. 아직 만들지 않은
 * 화면은 Placeholder로 받는다. 메뉴에서 "없는 주소입니다"가 나오면 안 만든 것인지 주소가
 * 틀린 것인지 알 수 없다.
 */
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router'
import { Header } from './components/Header'
import { MemberOnly, NotReady } from './components/Placeholder'
import { PendingNotice } from './components/PendingNotice'
import { AuthProvider } from './components/AuthProvider'
import { ApprovalsPage } from './features/auth/ApprovalsPage'
import { LoginPage } from './features/auth/LoginPage'
import { SignupPage } from './features/auth/SignupPage'
import { NoticeDetailPage } from './features/board/NoticeDetailPage'
import { useState } from 'react'
import { NoticeListPage } from './features/board/NoticeListPage'
import { GalleryPage } from './features/gallery/GalleryPage'
import { AboutPage } from './features/home/AboutPage'
import { HomePage } from './features/home/HomePage'
import './styles/tokens.css'

function NoticeRoutes({
  children,
  changed,
}: {
  children: React.ReactNode
  changed: () => void
}) {
  const location = useLocation()
  const origin =
    /^\/notice\/\d+$/.test(location.pathname) && location.state?.origin
  const background =
    typeof origin === 'string' &&
    (/^\/notice(\?|$)/.test(origin) || origin === '/')
      ? origin
      : null
  return (
    <>
      <Routes location={background ?? location}>{children}</Routes>
      {background && (
        <Routes>
          <Route
            path="/notice/:noticeId"
            element={<NoticeDetailPage overlay changed={changed} />}
          />
        </Routes>
      )}
    </>
  )
}

function App() {
  const [revision, refresh] = useState(0)
  return (
    <BrowserRouter>
      <AuthProvider>
        <Header />
        <PendingNotice />
        {/* 헤더의 "본문으로 건너뛰기"가 여기로 온다 (디자인 시스템 8절). */}
        <main id="main">
          <NoticeRoutes changed={() => refresh((v) => v + 1)}>
            <Route path="/" element={<HomePage key={revision} />} />
            <Route path="/gallery" element={<GalleryPage />} />
            <Route path="/about" element={<AboutPage />} />

            {/* 공지는 공개다. 로그인하지 않은 방문자도 목록과 글을 본다 (board USER-STORIES 2절). */}
            <Route
              path="/notice"
              element={<NoticeListPage revision={revision} />}
            />
            <Route path="/notice/new" element={<NoticeListPage creating />} />
            <Route
              path="/notice/:noticeId/edit"
              element={<NoticeDetailPage editing />}
            />
            <Route path="/notice/:noticeId" element={<NoticeDetailPage />} />

            <Route
              path="/free"
              element={
                <MemberOnly
                  title="자유게시판"
                  body="동아리원끼리 이야기하는 게시판입니다."
                />
              }
            />
            <Route
              path="/archive"
              element={
                <MemberOnly
                  title="자료게시판"
                  body="스터디와 활동 자료를 파일로 주고받는 게시판입니다."
                />
              }
            />

            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
            <Route path="/password" element={<PasswordChangeNotReady />} />
            <Route
              path="/me"
              element={
                <NotReady
                  title="내 정보"
                  body="이메일과 이름, 역할을 보고 비밀번호를 바꾸거나 탈퇴하는 화면입니다."
                />
              }
            />

            <Route path="/admin/approvals" element={<ApprovalsPage />} />
            <Route
              path="/admin/members"
              element={
                <NotReady
                  title="회원 관리"
                  body="역할을 바꾸고 비밀번호를 초기화하는 화면입니다."
                />
              }
            />

            <Route path="*" element={<NotFound />} />
          </NoticeRoutes>
        </main>
      </AuthProvider>
    </BrowserRouter>
  )
}

// 임시 비밀번호로 로그인하면 여기로 온다 (auth 4-2-4). 화면은 #51에서 만들고 이 자리를 대체한다.
function PasswordChangeNotReady() {
  return (
    <p>
      비밀번호를 변경해야 이용할 수 있습니다. 변경 화면은 아직 준비 중입니다.
      운영진에게 문의해 주세요.
    </p>
  )
}

function NotFound() {
  return (
    <p>
      없는 주소입니다. <Link to="/">첫 화면으로</Link>
    </p>
  )
}

export default App
