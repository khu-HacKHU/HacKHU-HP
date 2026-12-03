package com.hackhu.hp.domain.auth.service;

import java.nio.charset.StandardCharsets;
import org.springframework.security.crypto.password.PasswordEncoder;

/** 입력한 비밀번호와 저장한 bcrypt 해시를 비교한다. 로그인, 비밀번호 변경, 탈퇴가 같이 쓴다. */
final class PasswordMatching {

    // bcrypt는 비밀번호의 앞 72바이트만 쓴다. 넘으면 Spring Security가 예외를 던진다.
    private static final int MAX_BCRYPT_PASSWORD_BYTES = 72;

    private PasswordMatching() {}

    /**
     * 72바이트가 넘는 비밀번호는 가입 규칙상 저장될 수 없으므로 틀린 것으로 본다. 응답 시간을 맞추려고 bcrypt 계산은 그대로 한다.
     *
     * @param hash 비교할 bcrypt 해시. null이 아니다
     */
    static boolean matches(PasswordEncoder passwordEncoder, String rawPassword, String hash) {
        if (rawPassword.getBytes(StandardCharsets.UTF_8).length > MAX_BCRYPT_PASSWORD_BYTES) {
            // 빈 문자열은 bcrypt 계산 없이 false가 될 수 있어 아무 값이나 넣는다.
            passwordEncoder.matches("timing-placeholder", hash);
            return false;
        }
        return passwordEncoder.matches(rawPassword, hash);
    }
}
