package com.hackhu.hp.domain.user.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * 탈퇴 요청 (docs/spec/auth/backend/4-2-INTERACTION-CONTRACT.md 4-2-9). 탈퇴는 되돌릴 수 없으므로 access 토큰만으로 하지
 * 않고 지금 비밀번호를 다시 받는다 (DECISIONS.md A16).
 */
public record WithdrawalRequest(@NotBlank(message = "비밀번호를 입력해주세요.") String password) {

    // 비밀번호가 로그나 예외 메시지에 찍히지 않게 한다 (CWE-532).
    @Override
    public String toString() {
        return "WithdrawalRequest[password=***]";
    }
}
