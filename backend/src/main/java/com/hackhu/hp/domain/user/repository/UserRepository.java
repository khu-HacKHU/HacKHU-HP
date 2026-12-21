package com.hackhu.hp.domain.user.repository;

import com.hackhu.hp.domain.user.entity.User;
import com.hackhu.hp.global.auth.Role;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

public interface UserRepository extends JpaRepository<User, Long> {

    /** 활성 계정이 이 이메일을 쓰는지. 탈퇴한 계정은 email이 NULL이라 걸리지 않는다. */
    boolean existsByEmail(String email);

    /** 이 이메일을 쓰는 활성 계정. 탈퇴한 계정은 email이 NULL이라 나오지 않는다. */
    Optional<User> findByEmail(String email);

    /** 이 역할의 활성 계정 수. 탈퇴한 계정은 세지 않는다. */
    long countByRoleAndWithdrawnAtIsNull(Role role);

    /**
     * 화면에 보여 줄 회원 이름을 한 번에 읽는다 ({@link
     * com.hackhu.hp.domain.user.service.UserQueryService#findDisplayNames}).
     *
     * <p>{@code id}와 {@code name}만 선택한다. 엔티티를 읽지 않으므로 이메일과 역할이 다른 기능으로 넘어가지 않는다 (auth 5-1-9).
     *
     * <p>탈퇴한 계정은 빠진다. 탈퇴하면 {@code name}이 NULL이 되고 {@code ck_users_withdrawn_fields}가 그것을 보장하므로, 돌아온
     * 이름은 모두 NULL이 아니다.
     */
    @Query(
            """
            select new com.hackhu.hp.domain.user.repository.UserDisplayName(u.id, u.name)
            from User u
            where u.id in :ids and u.withdrawnAt is null
            """)
    List<UserDisplayName> findDisplayNames(@Param("ids") Collection<Long> ids);

    /**
     * 일반 로그인. 비밀번호를 검증한 뒤 활성 계정의 행을 잠그고 지금 해시를 읽는다 (5-2-3).
     *
     * <p>읽은 해시가 검증한 해시와 같을 때만 세션을 만든다. 검증과 세션 생성 사이에 비밀번호가 바뀌었으면 해시가 달라 실패한다. 아직 커밋하지 않은 변경은 이 잠금이
     * 기다린다.
     */
    @Query(
            value =
                    "SELECT password_hash FROM users WHERE id = :id AND withdrawn_at IS NULL FOR UPDATE",
            nativeQuery = true)
    Optional<String> findPasswordHashForUpdate(@Param("id") long id);

    /**
     * 임시 비밀번호 로그인. 검증한 해시가 아직 현재 값이고, 쓰지 않았고, 만료되지 않았을 때만 사용으로 기록한다 (5-2-3).
     *
     * <p>같은 임시 비밀번호로 동시에 로그인해도 한 요청만 1행을 바꾼다. 검증 직후 새 임시 비밀번호가 발급되면 해시가 달라 0행이다.
     *
     * @return 바뀐 행 수. 1일 때만 세션을 만든다
     */
    @Transactional
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(
            value =
                    """
                    UPDATE users
                       SET temp_password_used_at = now()
                     WHERE id = :id
                       AND password_hash = :verifiedHash
                       AND withdrawn_at IS NULL
                       AND temp_password_used_at IS NULL
                       AND temp_password_expires_at > now()
                    """,
            nativeQuery = true)
    int markTemporaryPasswordUsed(@Param("id") long id, @Param("verifiedHash") String verifiedHash);

    /**
     * 비밀번호 변경. 검증한 해시가 아직 현재 값일 때만 바꾼다 (5-2-3). 호출하는 쪽의 트랜잭션 안에서 부른다.
     *
     * <p>비밀번호 변경 필요 상태를 풀고 임시 비밀번호 기록을 비운다. 검증 직후 다른 기기에서 비밀번호가 바뀌었거나 임시 비밀번호가 발급되었거나 탈퇴했으면 0행이다.
     *
     * @return 바뀐 행 수. 1일 때만 세션을 폐기하고 새 세션을 만든다
     */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(
            value =
                    """
                    UPDATE users
                       SET password_hash = :newHash,
                           must_change_password = false,
                           temp_password_expires_at = NULL,
                           temp_password_used_at = NULL
                     WHERE id = :id
                       AND password_hash = :verifiedHash
                       AND withdrawn_at IS NULL
                    """,
            nativeQuery = true)
    int changePasswordIfCurrent(
            @Param("id") long id,
            @Param("verifiedHash") String verifiedHash,
            @Param("newHash") String newHash);

    /**
     * 관리자가 아닌 회원의 탈퇴. 검증한 해시가 아직 현재 값이고 관리자가 아닐 때만 익명화한다 (5-2-3). 호출하는 쪽의 트랜잭션 안에서 부른다.
     *
     * <p>그 사이 관리자로 승격되었으면 0행이 되어 마지막 관리자 확인을 건너뛰지 않는다.
     *
     * @return 바뀐 행 수. 0이면 다시 읽어 맞는 경로로 처리한다
     */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(
            value =
                    """
                    UPDATE users
                       SET email = NULL, name = NULL, password_hash = NULL, withdrawn_at = now()
                     WHERE id = :id
                       AND password_hash = :verifiedHash
                       AND withdrawn_at IS NULL
                       AND role <> 'ADMIN'
                    """,
            nativeQuery = true)
    int withdrawNonAdminIfCurrent(@Param("id") long id, @Param("verifiedHash") String verifiedHash);

    /**
     * 관리자의 탈퇴. {@link com.hackhu.hp.domain.user.service.ActiveAdminLock}을 잡은 트랜잭션 안에서만 부른다 (5-2-3,
     * 5-2-4).
     *
     * @return 바뀐 행 수. 0이면 다시 읽어 맞는 경로로 처리한다
     */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(
            value =
                    """
                    UPDATE users
                       SET email = NULL, name = NULL, password_hash = NULL, withdrawn_at = now()
                     WHERE id = :id
                       AND password_hash = :verifiedHash
                       AND withdrawn_at IS NULL
                       AND role = 'ADMIN'
                    """,
            nativeQuery = true)
    int withdrawAdminIfCurrent(@Param("id") long id, @Param("verifiedHash") String verifiedHash);

    /** 회원 목록. 탈퇴한 계정은 나오지 않는다 (4-2-10). */
    Page<User> findByWithdrawnAtIsNull(Pageable pageable);

    /** 이 역할의 회원 목록. 탈퇴한 계정은 나오지 않는다 (4-2-10). */
    Page<User> findByRoleAndWithdrawnAtIsNull(Role role, Pageable pageable);

    /**
     * 가입 승인. 아직 승인 대기인 활성 계정만 동아리원으로 바꾼다 (5-2-2).
     *
     * <p>승인과 거절이 동시에 오면 행 잠금으로 한쪽만 조건을 만족한다.
     *
     * @return 바뀐 행 수. 0이면 대상이 없거나 이미 처리되었다
     */
    @Transactional
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(
            value =
                    """
                    UPDATE users
                       SET role = 'MEMBER', approved_at = now()
                     WHERE id = :id
                       AND role = 'PENDING'
                       AND withdrawn_at IS NULL
                    """,
            nativeQuery = true)
    int approvePending(@Param("id") long id);

    /**
     * 가입 거절. 아직 승인 대기인 활성 계정의 행을 지운다 (5-2-2, DECISIONS.md A7). 로그인 세션과 refresh 토큰은 CASCADE로 함께
     * 지워진다.
     *
     * @return 지운 행 수. 0이면 대상이 없거나 이미 처리되었다
     */
    @Transactional
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(
            value =
                    """
                    DELETE FROM users
                     WHERE id = :id
                       AND role = 'PENDING'
                       AND withdrawn_at IS NULL
                    """,
            nativeQuery = true)
    int deletePending(@Param("id") long id);

    /**
     * 활성 관리자 행을 {@code id} 오름차순으로 모두 잠그고 ID를 돌려준다 (5-2-4). 직접 부르지 않고 {@link
     * com.hackhu.hp.domain.user.service.ActiveAdminLock}을 쓴다.
     *
     * <p>이 잠금을 잡은 트랜잭션이 끝날 때까지 다른 관리자의 강등과 탈퇴가 기다린다. 기다리는 동안 관리자가 아니게 된 행은 결과에서 빠진다.
     */
    @Query(
            value =
                    """
                    SELECT id
                      FROM users
                     WHERE role = 'ADMIN'
                       AND withdrawn_at IS NULL
                     ORDER BY id
                       FOR UPDATE
                    """,
            nativeQuery = true)
    List<Long> lockActiveAdminIds();

    /**
     * 활성 회원의 역할이 아직 {@code expectedRoles} 중 하나일 때만 바꾼다 (5-2-4). 호출하는 쪽의 트랜잭션 안에서 부른다.
     *
     * <p>처음 읽은 역할로 고른 경로의 전제를 조건에 넣는다. 그 사이 대상이 관리자가 되었으면 0행이 되어 마지막 관리자 확인을 건너뛰지 않는다.
     *
     * @return 바뀐 행 수. 0이면 다시 읽어 맞는 경로로 처리한다
     */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(
            """
            update User u
               set u.role = :newRole
             where u.id = :id
               and u.role in :expectedRoles
               and u.withdrawnAt is null
            """)
    int updateRoleIfCurrentIn(
            @Param("id") long id,
            @Param("newRole") Role newRole,
            @Param("expectedRoles") Collection<Role> expectedRoles);

    /** 임시 비밀번호 발급 (5-2-3). 만료는 로그인 판정과 같은 DB {@code now()}로 정한다. 호출하는 쪽의 트랜잭션 안에서 부른다. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(
            value =
                    """
                    UPDATE users
                       SET password_hash = :hash,
                           must_change_password = true,
                           temp_password_expires_at = now() + interval '24 hours',
                           temp_password_used_at = NULL
                     WHERE id = :id
                    """,
            nativeQuery = true)
    int issueTemporaryPassword(@Param("id") long id, @Param("hash") String hash);

    @org.springframework.data.jpa.repository.Lock(
            jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query(
            "select u from User u where u.id in (:actor, :target) and u.withdrawnAt is null order by u.id")
    List<User> lockResetParticipants(@Param("actor") long actor, @Param("target") long target);
}
