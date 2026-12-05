package com.hackhu.hp.domain.user.dto;

import com.hackhu.hp.domain.user.entity.User;
import com.hackhu.hp.global.auth.Role;
import java.time.Instant;

/**
 * 내 정보 (docs/spec/auth/backend/4-2-INTERACTION-CONTRACT.md 4-2-7). 본인에게만 준다.
 *
 * <p>이메일을 담으므로 다른 사람에게 보이는 응답에 재사용하지 않는다 (5-1-9).
 *
 * @param mustChangePassword 비밀번호 변경 필요 상태. 프론트엔드가 비밀번호 변경 화면으로 보낼지 정한다
 */
public record MyInfoResponse(
        long id,
        String email,
        String name,
        Role role,
        boolean mustChangePassword,
        Instant createdAt) {

    public static MyInfoResponse from(User user) {
        return new MyInfoResponse(
                user.getId(),
                user.getEmail(),
                user.getName(),
                user.getRole(),
                user.isMustChangePassword(),
                user.getCreatedAt());
    }
}
