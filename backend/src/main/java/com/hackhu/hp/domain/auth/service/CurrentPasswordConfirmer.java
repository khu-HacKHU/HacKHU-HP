package com.hackhu.hp.domain.auth.service;

import static com.hackhu.hp.global.security.AuthRateLimits.PASSWORD_CONFIRM_FAILURES_PER_USER;

import com.hackhu.hp.domain.auth.exception.AuthErrorCode;
import com.hackhu.hp.domain.user.entity.User;
import com.hackhu.hp.domain.user.repository.UserRepository;
import com.hackhu.hp.global.error.BusinessException;
import com.hackhu.hp.global.error.TooManyRequestsException;
import com.hackhu.hp.global.security.RateLimiter;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * 비밀번호 변경과 탈퇴에서 지금 비밀번호를 다시 확인한다 (5-1-3, 5-1-7, DECISIONS.md A16).
 *
 * <p>두 API가 사용자 ID 하나로 같은 카운터를 센다. 확인하기 전에 한 번을 잡고, 맞으면 돌려준다. 그래서 틀린 시도만 남는다 (3-1-4). bcrypt 계산은
 * 트랜잭션 밖에서 한다.
 *
 * <p>확인은 쓰기 직전의 확인을 대신하지 않는다. 부르는 쪽은 돌려받은 해시가 아직 현재 값일 때만 쓰는 조건부 갱신을 실행한다 (5-2-3).
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class CurrentPasswordConfirmer {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final RateLimiter rateLimiter;

    /**
     * 지금 비밀번호가 맞는지 확인한다.
     *
     * @return 확인한 활성 계정. 확인에 쓴 해시는 {@link User#getPasswordHash()}다
     * @throws TooManyRequestsException 5분에 10번 넘게 틀림. 비밀번호를 확인하지 않는다
     * @throws BusinessException 비밀번호가 틀렸거나 계정이 그 사이 탈퇴했음. {@code AUTH_WRONG_PASSWORD}
     */
    public User confirm(long userId, String rawPassword) {
        String key = String.valueOf(userId);
        RateLimiter.Decision decision =
                rateLimiter.tryAcquire(PASSWORD_CONFIRM_FAILURES_PER_USER, key);
        if (!decision.allowed()) {
            // 창마다 처음 거부할 때만 남긴다 (CWE-779).
            if (decision.firstRejection()) {
                log.info("비밀번호 확인 요청 제한: userId={}", userId);
            }
            throw new TooManyRequestsException(decision.retryAfter());
        }

        User user =
                userRepository
                        .findById(userId)
                        .filter(u -> u.getWithdrawnAt() == null)
                        .orElse(null);
        if (user == null
                || !PasswordMatching.matches(
                        passwordEncoder, rawPassword, user.getPasswordHash())) {
            // 잡아 둔 한 번은 실패로 남는다.
            log.info("지금 비밀번호 확인 실패: userId={}", userId);
            throw new BusinessException(AuthErrorCode.AUTH_WRONG_PASSWORD);
        }
        rateLimiter.release(PASSWORD_CONFIRM_FAILURES_PER_USER, key);
        return user;
    }
}
