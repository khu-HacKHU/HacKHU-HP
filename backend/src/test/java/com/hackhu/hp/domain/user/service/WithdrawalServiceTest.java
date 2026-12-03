package com.hackhu.hp.domain.user.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowableOfType;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.hackhu.hp.domain.auth.repository.LoginSessionRepository;
import com.hackhu.hp.domain.auth.service.CurrentPasswordConfirmer;
import com.hackhu.hp.domain.user.entity.User;
import com.hackhu.hp.domain.user.exception.UserErrorCode;
import com.hackhu.hp.domain.user.repository.UserRepository;
import com.hackhu.hp.global.auth.Role;
import com.hackhu.hp.global.error.BusinessException;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** 실제 DB로 만들기 어려운 "두 번 다 경합" 경로 (5-2-3, 6-16 W6). 나머지는 MyAccountIntegrationTest가 본다. */
class WithdrawalServiceTest {

    private static final long USER_ID = 2L;
    private static final String PASSWORD = "correct-horse-battery";
    private static final String HASH = "hash";

    private final CurrentPasswordConfirmer confirmer = mock(CurrentPasswordConfirmer.class);
    private final UserRepository userRepository = mock(UserRepository.class);
    private final LoginSessionRepository loginSessionRepository =
            mock(LoginSessionRepository.class);
    private final ActiveAdminLock activeAdminLock = mock(ActiveAdminLock.class);
    private final WithdrawalService service =
            new WithdrawalService(
                    confirmer,
                    userRepository,
                    loginSessionRepository,
                    activeAdminLock,
                    new TransactionTemplate(mock(PlatformTransactionManager.class)));

    private static User userWithRole(Role role) {
        User user = User.signUp("member@example.com", "홍길동", HASH);
        ReflectionTestUtils.setField(user, "id", USER_ID);
        ReflectionTestUtils.setField(user, "role", role);
        return user;
    }

    @BeforeEach
    void confirmed() {
        when(confirmer.confirm(USER_ID, PASSWORD)).thenReturn(userWithRole(Role.MEMBER));
    }

    @Test
    void 조건부_갱신이_두_번_다_0행이면_409이고_세_번_시도하지_않는다() {
        when(userRepository.findById(USER_ID)).thenReturn(Optional.of(userWithRole(Role.MEMBER)));
        when(userRepository.withdrawNonAdminIfCurrent(USER_ID, HASH)).thenReturn(0);

        BusinessException e =
                catchThrowableOfType(
                        BusinessException.class, () -> service.withdraw(USER_ID, PASSWORD));

        assertThat(e.getErrorCode()).isEqualTo(UserErrorCode.AUTH_ROLE_CHANGE_CONFLICT);
        verify(userRepository, times(2)).withdrawNonAdminIfCurrent(USER_ID, HASH);
        verify(loginSessionRepository, never()).deleteAllOfUser(anyLong());
    }

    @Test
    void 잠근_뒤_두_번_다_관리자가_아니면_409이고_익명화하지_않는다() {
        when(userRepository.findById(USER_ID)).thenReturn(Optional.of(userWithRole(Role.ADMIN)));
        when(activeAdminLock.lockAndCheck(USER_ID))
                .thenReturn(ActiveAdminLock.Status.NOT_ACTIVE_ADMIN);

        BusinessException e =
                catchThrowableOfType(
                        BusinessException.class, () -> service.withdraw(USER_ID, PASSWORD));

        assertThat(e.getErrorCode()).isEqualTo(UserErrorCode.AUTH_ROLE_CHANGE_CONFLICT);
        verify(activeAdminLock, times(2)).lockAndCheck(USER_ID);
        verify(userRepository, never()).withdrawAdminIfCurrent(anyLong(), any());
        verify(loginSessionRepository, never()).deleteAllOfUser(anyLong());
    }
}
