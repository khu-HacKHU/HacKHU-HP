/*
 * 경로 정의를 한곳에 모은다 (frontend/AGENTS.md "라우팅").
 *
 * 헤더 메뉴(디자인 시스템 7절)가 가리키는 경로는 모두 여기 있어야 한다. 아직 만들지 않은
 * 화면은 Placeholder로 받는다. 메뉴에서 "없는 주소입니다"가 나오면 안 만든 것인지 주소가
 * 틀린 것인지 알 수 없다.
 */
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router'
import { Header } from './components/Header'
import styles from './components/Placeholder.module.css'
import { MemberOnly } from './components/Placeholder'
import { PendingNotice } from './components/PendingNotice'
import { AuthProvider } from './components/AuthProvider'
import { RequiredChange } from './features/auth/RequiredChange'
import { ApprovalsPage } from './features/auth/ApprovalsPage'
import { MemberBoard } from './features/board/MemberBoard'
import { LoginPage } from './features/auth/LoginPage'
import { lazy, Suspense } from 'react'
import { SignupPage } from './features/auth/SignupPage'
import { Community } from './features/board/Community'
import { NoticeDetailPage } from './features/board/NoticeDetailPage'
import { useState } from 'react'
import { NoticeListPage } from './features/board/NoticeListPage'
import { Library } from './features/board/Library'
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
                >
                  <MemberBoard section="FREE" view={Community} />
                </MemberOnly>
              }
            />
            <Route
              path="/archive"
              element={
                <MemberOnly
                  title="자료게시판"
                  body="스터디와 활동 자료를 파일로 주고받는 게시판입니다."
                >
                  <MemberBoard section="ARCHIVE" view={Library} />
                </MemberOnly>
              }
            />

            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
            <Route path="/password" element={<RequiredChange />} />
            <Route
              path="/me"
              element={
                <Suspense
                  fallback={<p role="status">내 정보를 불러오는 중입니다.</p>}
                >
                  <ProfilePage />
                </Suspense>
              }
            />

            <Route path="/admin/approvals" element={<ApprovalsPage />} />
            <Route path="/admin/members" element={<ApprovalsPage />} />
            <Route path="*" element={<NotFound />} />
          </NoticeRoutes>
        </main>
      </AuthProvider>
    </BrowserRouter>
  )
}

function NotFound() {
  return <NotReady title="404" body="없는 주소입니다." />
}

function NotReady({ title, body }: { title: string; body: string }) {
  return (
    <section className={styles.page}>
      <div className={styles.card}>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.body}>{body}</p>
        <Link className={styles.button} to="/">
          첫 화면으로
        </Link>
      </div>
    </section>
  )
}

const ProfilePage = lazy(async () => ({
  default: (await import('./features/auth/ProfilePage')).ProfilePage,
}))

export default App
