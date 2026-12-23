import { Link } from 'react-router'
import { useAuth } from '../lib/useAuth'
import s from './Placeholder.module.css'

type NotReadyProps = {
  /** 이 자리에 들어올 화면 이름. 예: 공지 목록 */
  title: string
  /** 그 화면이 할 일 한 줄. */
  body: string
}

/** 만들 예정인 화면 자리. */
export function NotReady(props: NotReadyProps) {
  return <PageMessage {...props} note="이 화면은 아직 준비 중입니다." />
}

export function PageMessage({
  title,
  body,
  note,
  to = '/',
  action = '첫 화면으로',
  alert = false,
}: NotReadyProps & {
  note?: string
  to?: string
  action?: string
  alert?: boolean
}) {
  return (
    <section className={s.page}>
      <div className={s.card}>
        <h1 className={s.title}>{title}</h1>
        <p className={s.body} role={alert ? 'alert' : undefined}>
          {body}
        </p>
        {note && <p className={s.note}>{note}</p>}
        <Link className={s.button} to={to}>
          {action}
        </Link>
      </div>
    </section>
  )
}

/**
 * 동아리원만 보는 게시판 자리.
 *
 * 자유게시판과 자료게시판은 방문자에게도 메뉴에 보이고, 누르면 회원 전용 안내가 나온다
 * (디자인 시스템 7절). 권한 검사는 서버가 한다. 이 화면은 안내일 뿐이다.
 */
export function MemberOnly({
  title,
  body,
  children,
}: NotReadyProps & { children?: React.ReactNode }) {
  const { session, restoring } = useAuth()

  if (restoring) {
    // 복구가 끝나기 전에는 로그인 여부를 단정하지 않는다. 안내가 깜빡이는 것을 막는다.
    return null
  }

  if (session === null) {
    return (
      <section className={s.page}>
        <div className={s.card}>
          <h1 className={s.title}>{title}</h1>
          <p className={s.body}>{body}</p>
          <p className={s.warn}>
            동아리원만 볼 수 있습니다.
            <br />
            먼저 로그인하세요.
          </p>
          <div className={s.actions}>
            <Link className={s.primaryButton} to="/login">
              로그인하기
            </Link>
            <Link className={s.button} to="/signup">
              가입하기
            </Link>
          </div>
        </div>
      </section>
    )
  }

  if (session.user.role === 'PENDING') {
    // 승인 조건은 헤더 아래 PendingNotice에서 이미 안내한다.
    return <PageMessage title={title} body={body} />
  }

  return children ?? <NotReady title={title} body={body} />
}
