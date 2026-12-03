package com.hackhu.hp.domain.auth.service;

import com.hackhu.hp.domain.auth.entity.SessionRevokeReason;
import com.hackhu.hp.domain.auth.exception.AuthErrorCode;
import com.hackhu.hp.domain.auth.repository.LoginSessionRepository;
import com.hackhu.hp.domain.user.entity.User;
import com.hackhu.hp.domain.user.repository.UserRepository;
import com.hackhu.hp.global.error.BusinessException;
import com.hackhu.hp.global.error.CommonErrorCode;
import com.hackhu.hp.global.error.ErrorResponse;
import com.hackhu.hp.global.error.TooManyRequestsException;
import java.time.Clock;
import java.util.List;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 비밀번호 변경 (docs/spec/auth/backend/4-2-INTERACTION-CONTRACT.md 4-2-8, 5-2-QUALITY-CONCURRENCY.md
 * 5-2-3).
 *
 * <p>임시 비밀번호로 로그인했거나 처음 관리자처럼 비밀번호 변경 필요 상태인 사람도 같은 메서드로 바꾼다. 그때 지금 비밀번호는 임시 비밀번호나 초기 비밀번호다.
 *
 * <ol>
 *   <li>지금 비밀번호를 확인한다. 요청 횟수 제한도 여기서 센다 ({@link CurrentPasswordConfirmer}).
 *   <li>새 비밀번호가 이메일과 같은지 본다. 이메일은 요청에 없어서 Bean Validation이 볼 수 없다.
 *   <li>새 비밀번호를 bcrypt로 해시한다. 트랜잭션 밖에서 한다.
 *   <li>한 트랜잭션에서 검증한 해시가 아직 현재 값일 때만 바꾸고, 그 사용자의 살아 있는 세션을 모두 폐기한 뒤 이 기기의 새 세션을 만든다.
 * </ol>
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class PasswordChangeService {

    static final String NEW_PASSWORD_FIELD = "newPassword";
    static final String SAME_AS_EMAIL_REASON = "비밀번호는 이메일과 다르게 입력해주세요.";

    private final CurrentPasswordConfirmer currentPasswordConfirmer;
    private final UserRepository userRepository;
    private final LoginSessionRepository loginSessionRepository;
    private final SessionIssuer sessionIssuer;
    private final PasswordEncoder passwordEncoder;
    private final TransactionTemplate transactionTemplate;
    private final Clock clock;

    /**
     * @param currentPassword 지금 비밀번호. 임시 비밀번호로 로그인했으면 임시 비밀번호
     * @param newPassword 비밀번호 규칙과 "지금 비밀번호와 다름"을 Bean Validation으로 통과한 값
     * @return 새 로그인 세션의 토큰. 본문은 로그인 응답과 같다
     * @throws TooManyRequestsException 요청 횟수 제한
     * @throws BusinessException 지금 비밀번호가 틀렸거나 검증 직후 바뀌었으면 {@code AUTH_WRONG_PASSWORD}, 새 비밀번호가 이메일과
     *     같으면 {@code INVALID_INPUT}
     */
    public IssuedTokens changePassword(long userId, String currentPassword, String newPassword) {
        User user = currentPasswordConfirmer.confirm(userId, currentPassword);
        String verifiedHash = user.getPasswordHash();
        if (newPassword.equalsIgnoreCase(user.getEmail())) {
            log.info("비밀번호 변경: userId={}, result=INVALID_INPUT", userId);
            throw new BusinessException(
                    CommonErrorCode.INVALID_INPUT,
                    List.of(
                            new ErrorResponse.FieldError(
                                    NEW_PASSWORD_FIELD, SAME_AS_EMAIL_REASON)));
        }

        String newHash = passwordEncoder.encode(newPassword);
        IssuedTokens issued =
                transactionTemplate.execute(status -> change(userId, verifiedHash, newHash));
        if (issued == null) {
            // 확인 직후 다른 기기에서 비밀번호가 바뀌었거나 초기화되었거나 탈퇴했다. 틀린 경우와 같은 400이다 (5-2-3).
            log.info("비밀번호 변경: userId={}, result=WRONG_PASSWORD", userId);
            throw new BusinessException(AuthErrorCode.AUTH_WRONG_PASSWORD);
        }
        log.info("비밀번호 변경: userId={}, result=CHANGED", userId);
        return issued;
    }

    // 바꿨으면 새 세션의 토큰, 그 사이 해시가 바뀌었으면 null.
    private IssuedTokens change(long userId, String verifiedHash, String newHash) {
        // 이 갱신이 users 행을 잠근다. 같은 행을 잠그고 세션을 만드는 로그인과 차례로 처리된다 (5-2-1).
        if (userRepository.changePasswordIfCurrent(userId, verifiedHash, newHash) != 1) {
            return null;
        }
        // 이 기기의 세션도 폐기한다. 변경 전에 발급한 access 토큰은 발급 시각과 상관없이 모두 거부된다 (4-2-8, T3).
        loginSessionRepository.revokeAllOfUser(
                userId, SessionRevokeReason.PASSWORD_CHANGED, clock.instant());
        // 조건부 갱신이 영속성 컨텍스트를 비웠으므로 바뀐 값(mustChangePassword = false)을 다시 읽는다.
        User updated = userRepository.findById(userId).orElseThrow();
        return sessionIssuer.startSession(updated);
    }
}
