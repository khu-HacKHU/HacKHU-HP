package com.hackhu.hp.domain.user.dto;

import com.hackhu.hp.domain.user.dto.validation.NewPasswordDiffers;
import com.hackhu.hp.domain.user.dto.validation.Password;
import jakarta.validation.constraints.NotBlank;

/**
 * 비밀번호 변경 요청 (docs/spec/auth/backend/4-2-INTERACTION-CONTRACT.md 4-2-8).
 *
 * <p>계약의 두 필드만 받는다. 바꿀 사람은 본문이 아니라 access 토큰에서 정한다 (5-1-8, CWE-915). 새 비밀번호가 이메일과 같은지는 이메일이 요청에
 * 없으므로 서비스가 본다.
 *
 * @param currentPassword 지금 비밀번호. 임시 비밀번호로 로그인했으면 임시 비밀번호. 규칙을 검사하지 않는다. 규칙이 생기기 전의 비밀번호일 수 있다
 */
@NewPasswordDiffers
public record PasswordChangeRequest(
        @NotBlank(message = "지금 비밀번호를 입력해주세요.") String currentPassword,
        @NotBlank(message = "새 비밀번호를 입력해주세요.") @Password String newPassword) {

    // 비밀번호가 로그나 예외 메시지에 찍히지 않게 한다 (CWE-532).
    @Override
    public String toString() {
        return "PasswordChangeRequest[currentPassword=***, newPassword=***]";
    }
}
