/*
 * 게시판 화면 테스트에서 로그인 상태를 만드는 도우미.
 *
 * AuthProvider는 뜰 때 refresh를 부르고 복구가 끝날 때까지 restoring이다. 역할에 따라 버튼이
 * 보이는지만 보는 테스트에서는 그 과정이 필요 없으므로 Context에 값을 바로 넣는다.
 *
 * 사용자를 만드는 함수는 testUser.ts에 있다. 한 파일에서 같이 내보내면 Fast refresh가 꺼진다.
 */
import type { ReactNode } from 'react'
import { AuthContext } from '../../lib/authContext'
import type { AuthUser } from '../../lib/session'

type Props = {
  /** null이면 로그인하지 않은 방문자다. */
  user?: AuthUser | null
  /** 복구가 끝나지 않은 상태를 보려면 true. */
  restoring?: boolean
  children: ReactNode
}

export function WithAuth({ user = null, restoring = false, children }: Props) {
  const session = user === null ? null : { user, accessToken: 'test-token' }
  return (
    <AuthContext.Provider value={{ session, restoring }}>
      {children}
    </AuthContext.Provider>
  )
}
