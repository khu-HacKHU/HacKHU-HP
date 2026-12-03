package com.hackhu.hp.domain.user.service;

import com.hackhu.hp.domain.auth.exception.AuthErrorCode;
import com.hackhu.hp.domain.auth.repository.LoginSessionRepository;
import com.hackhu.hp.domain.auth.service.CurrentPasswordConfirmer;
import com.hackhu.hp.domain.user.entity.User;
import com.hackhu.hp.domain.user.exception.UserErrorCode;
import com.hackhu.hp.domain.user.repository.UserRepository;
import com.hackhu.hp.global.auth.Role;
import com.hackhu.hp.global.error.BusinessException;
import com.hackhu.hp.global.error.ErrorCode;
import com.hackhu.hp.global.error.TooManyRequestsException;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 탈퇴 (docs/spec/auth/backend/4-2-INTERACTION-CONTRACT.md 4-2-9, 5-2-QUALITY-CONCURRENCY.md 5-2-3,
 * 5-2-4).
 *
 * <p>행을 지우지 않고 이메일, 이름, 비밀번호 해시를 비운다. 글과 앨범은 {@code users.id}를 참조하므로 그대로 남고, 작성자 이름은 {@link
 * UserQueryService#findDisplayNames}에서 빠져 "탈퇴한 회원"으로 보인다 (DECISIONS.md A7).
 *
 * <ol>
 *   <li>지금 비밀번호를 확인한다. 요청 횟수 제한도 여기서 센다. 트랜잭션 밖에서 한다.
 *   <li>한 트랜잭션에서 다시 읽은 역할로 경로를 고른다. 관리자면 {@link ActiveAdminLock}을 먼저 잡고, 마지막 활성 관리자면 409다.
 *   <li>검증한 해시와 고른 경로의 역할 조건을 넣어 익명화하고, 1행이면 그 사용자의 세션을 모두 지운다.
 *   <li>0행이거나 잠근 뒤 관리자가 아니게 되었으면 새 트랜잭션에서 한 번만 다시 처리한다. 또 그러면 409다.
 * </ol>
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class WithdrawalService {

    private final CurrentPasswordConfirmer currentPasswordConfirmer;
    private final UserRepository userRepository;
    private final LoginSessionRepository loginSessionRepository;
    private final ActiveAdminLock activeAdminLock;
    private final TransactionTemplate transactionTemplate;

    /**
     * @param password 지금 비밀번호
     * @throws TooManyRequestsException 요청 횟수 제한
     * @throws BusinessException 비밀번호가 틀렸거나 검증 직후 바뀌었으면 {@code AUTH_WRONG_PASSWORD}, 마지막 활성 관리자면
     *     {@code AUTH_LAST_ADMIN}, 역할이 계속 바뀌면 {@code AUTH_ROLE_CHANGE_CONFLICT}
     */
    public void withdraw(long userId, String password) {
        User confirmed = currentPasswordConfirmer.confirm(userId, password);
        String verifiedHash = confirmed.getPasswordHash();

        Attempt attempt = attemptInTransaction(userId, verifiedHash);
        if (attempt.result() == Result.CONFLICT) {
            attempt = attemptInTransaction(userId, verifiedHash);
        }
        // 커밋이 끝난 뒤에 남긴다. 이메일과 이름은 남기지 않는다 (5-1-9, CWE-532).
        log.info("탈퇴: userId={}, role={}, result={}", userId, attempt.role(), attempt.result());
        if (attempt.result().errorCode != null) {
            throw new BusinessException(attempt.result().errorCode);
        }
    }

    private Attempt attemptInTransaction(long userId, String verifiedHash) {
        return transactionTemplate.execute(status -> attempt(userId, verifiedHash));
    }

    private Attempt attempt(long userId, String verifiedHash) {
        Optional<User> found =
                userRepository.findById(userId).filter(user -> user.getWithdrawnAt() == null);
        if (found.isEmpty()) {
            return new Attempt(Result.WRONG_PASSWORD, null);
        }
        Role role = found.get().getRole();
        if (!verifiedHash.equals(found.get().getPasswordHash())) {
            // 확인한 뒤 다른 곳에서 비밀번호가 바뀌었거나 초기화되었다.
            return new Attempt(Result.WRONG_PASSWORD, role);
        }

        int updated;
        if (role == Role.ADMIN) {
            ActiveAdminLock.Status status = activeAdminLock.lockAndCheck(userId);
            if (status == ActiveAdminLock.Status.LAST_ADMIN) {
                return new Attempt(Result.LAST_ADMIN, role);
            }
            if (status == ActiveAdminLock.Status.NOT_ACTIVE_ADMIN) {
                return new Attempt(Result.CONFLICT, role);
            }
            updated = userRepository.withdrawAdminIfCurrent(userId, verifiedHash);
        } else {
            updated = userRepository.withdrawNonAdminIfCurrent(userId, verifiedHash);
        }
        if (updated == 0) {
            // 역할이 바뀌었거나, 비밀번호가 바뀌었거나, 이미 탈퇴했다. 다시 읽어 맞는 결과를 정한다.
            return new Attempt(Result.CONFLICT, role);
        }
        // 그 사용자의 로그인 세션을 모두 지운다. refresh 토큰은 CASCADE로 함께 지워진다 (3-2-DESIGN-DB-SCHEMA.md).
        loginSessionRepository.deleteAllOfUser(userId);
        return new Attempt(Result.WITHDRAWN, role);
    }

    // 로그의 result 값이다 (5-3-9).
    private enum Result {
        WITHDRAWN(null),
        WRONG_PASSWORD(AuthErrorCode.AUTH_WRONG_PASSWORD),
        LAST_ADMIN(UserErrorCode.AUTH_LAST_ADMIN),
        CONFLICT(UserErrorCode.AUTH_ROLE_CHANGE_CONFLICT);

        private final ErrorCode errorCode;

        Result(ErrorCode errorCode) {
            this.errorCode = errorCode;
        }
    }

    /** 한 번의 처리 결과와 그때 읽은 역할. 계정이 없으면 역할은 null이다. */
    private record Attempt(Result result, Role role) {}
}
