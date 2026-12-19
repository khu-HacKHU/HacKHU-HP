package com.hackhu.hp.domain.user.service;

import com.hackhu.hp.domain.auth.entity.SessionRevokeReason;
import com.hackhu.hp.domain.auth.repository.LoginSessionRepository;
import com.hackhu.hp.domain.user.dto.TemporaryPasswordResponse;
import com.hackhu.hp.domain.user.exception.UserErrorCode;
import com.hackhu.hp.domain.user.repository.UserRepository;
import com.hackhu.hp.global.auth.Role;
import com.hackhu.hp.global.error.BusinessException;
import com.hackhu.hp.global.error.CommonErrorCode;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

@Slf4j
@Service
@RequiredArgsConstructor
public class TemporaryPasswordService {
    private static final SecureRandom RANDOM = new SecureRandom();
    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final LoginSessionRepository sessions;
    private final TransactionTemplate transactions;
    private final Clock clock;

    public TemporaryPasswordResponse issue(long actorId, long targetId) {
        if (actorId == targetId) {
            throw new BusinessException(CommonErrorCode.FORBIDDEN);
        }
        byte[] bytes = new byte[12];
        RANDOM.nextBytes(bytes);
        String password = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        String hash = encoder.encode(password);
        Instant expires = transactions.execute(status -> reset(actorId, targetId, hash));
        log.info("임시 비밀번호 발급: actorId={}, targetId={}, result=SUCCESS", actorId, targetId);
        return new TemporaryPasswordResponse(password, expires);
    }

    private Instant reset(long actorId, long targetId, String hash) {
        // 역할 변경과 경합할 때도 잠근 뒤 읽은 두 계정의 권한으로 판단한다.
        var active = users.lockResetParticipants(actorId, targetId);
        Role actor =
                active.stream()
                        .filter(u -> u.getId() == actorId)
                        .findFirst()
                        .orElseThrow(() -> new BusinessException(CommonErrorCode.FORBIDDEN))
                        .getRole();
        var target =
                active.stream()
                        .filter(u -> u.getId() == targetId)
                        .findFirst()
                        .orElseThrow(
                                () -> new BusinessException(UserErrorCode.AUTH_USER_NOT_FOUND));
        boolean lower = target.getRole() == Role.MEMBER || target.getRole() == Role.PENDING;
        if (actor != Role.ADMIN && !(actor == Role.STAFF && lower)) {
            throw new BusinessException(CommonErrorCode.FORBIDDEN);
        }
        Instant now = clock.instant();
        Instant expires = now.plus(Duration.ofHours(24));
        target.issueTemporaryPassword(hash, expires);
        sessions.revokeAllOfUser(targetId, SessionRevokeReason.PASSWORD_RESET, now);
        return expires;
    }
}
