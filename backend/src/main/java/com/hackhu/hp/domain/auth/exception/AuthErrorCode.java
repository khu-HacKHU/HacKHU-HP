package com.hackhu.hp.domain.auth.exception;

import com.hackhu.hp.global.error.ErrorCode;
import org.springframework.http.HttpStatus;

/** 로그인, 토큰, 비밀번호 확인 에러 코드 (docs/spec/auth/backend/5-3-QUALITY-ERROR-HANDLING.md 5-3-3, 5-3-9). */
public enum AuthErrorCode implements ErrorCode {
    /**
     * 로그인 실패. 이메일이 없거나, 비밀번호가 틀리거나, 탈퇴한 계정이거나, 임시 비밀번호가 만료되었거나 이미 쓰였거나, 검증 직후 비밀번호가 바뀐 경우 모두 같은 코드와
     * 메시지다. 어느 쪽이 틀렸는지 알려 주지 않는다 (USER-STORIES.md 2절).
     */
    AUTH_INVALID_CREDENTIALS(HttpStatus.UNAUTHORIZED, "이메일 또는 비밀번호가 올바르지 않습니다."),
    /**
     * 비밀번호 변경과 탈퇴에서 지금 비밀번호가 틀렸다. 확인한 직후 다른 곳에서 비밀번호가 바뀌었거나 탈퇴한 경우도 같다 (5-3-9). 프론트엔드가 토큰 문제로 오해해
     * refresh하지 않도록 401이 아니라 400이다 (4-2-8, 4-2-9).
     */
    AUTH_WRONG_PASSWORD(HttpStatus.BAD_REQUEST, "지금 비밀번호가 올바르지 않습니다.");

    private final HttpStatus status;
    private final String message;

    AuthErrorCode(HttpStatus status, String message) {
        this.status = status;
        this.message = message;
    }

    @Override
    public HttpStatus status() {
        return status;
    }

    @Override
    public String code() {
        return name();
    }

    @Override
    public String message() {
        return message;
    }
}
