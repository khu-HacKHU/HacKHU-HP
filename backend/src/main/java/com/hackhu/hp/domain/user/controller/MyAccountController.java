package com.hackhu.hp.domain.user.controller;

import com.hackhu.hp.domain.auth.controller.RefreshTokenCookies;
import com.hackhu.hp.domain.auth.dto.TokenResponse;
import com.hackhu.hp.domain.auth.service.IssuedTokens;
import com.hackhu.hp.domain.auth.service.PasswordChangeService;
import com.hackhu.hp.domain.user.dto.MyInfoResponse;
import com.hackhu.hp.domain.user.dto.PasswordChangeRequest;
import com.hackhu.hp.domain.user.dto.WithdrawalRequest;
import com.hackhu.hp.domain.user.service.MyInfoService;
import com.hackhu.hp.domain.user.service.WithdrawalService;
import com.hackhu.hp.global.auth.CurrentUser;
import com.hackhu.hp.global.auth.LoginUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * 내 정보 조회, 비밀번호 변경, 탈퇴 (docs/spec/auth/backend/4-2-INTERACTION-CONTRACT.md 4-2-7~9).
 *
 * <p>SecurityConfig가 승인 대기 회원 이상만 통과시킨다. 비밀번호 변경 필요 상태에서는 조회와 비밀번호 변경만 access 토큰 필터를 통과한다 (5-1-3).
 * 대상은 항상 토큰의 사용자이고 본문이나 경로로 받지 않는다 (CWE-639).
 */
@Tag(name = "내 정보", description = "로그인. 승인 대기 회원도 부를 수 있음")
@RestController
@RequiredArgsConstructor
public class MyAccountController {

    private final MyInfoService myInfoService;
    private final PasswordChangeService passwordChangeService;
    private final WithdrawalService withdrawalService;

    @Operation(summary = "내 정보 조회")
    @GetMapping("/api/v1/users/me")
    public MyInfoResponse getMyInfo(@CurrentUser LoginUser user) {
        return myInfoService.getMyInfo(user.id());
    }

    /**
     * 모든 로그인 세션을 폐기하고 이 기기에 새 세션을 준다. 본문은 로그인 응답과 같고 새 refresh 토큰을 쿠키로 준다. 토큰을 담으므로 캐시하지 않는다
     * (5-1-5).
     */
    @Operation(summary = "비밀번호 변경")
    @PutMapping(path = "/api/v1/users/me/password", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<TokenResponse> changePassword(
            @CurrentUser LoginUser user, @Valid @RequestBody PasswordChangeRequest request) {
        IssuedTokens issued =
                passwordChangeService.changePassword(
                        user.id(), request.currentPassword(), request.newPassword());
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .header(HttpHeaders.SET_COOKIE, RefreshTokenCookies.issue(issued.refreshToken()))
                .body(issued.body());
    }

    /** 계정을 익명화하고 모든 세션을 지운 뒤 refresh 쿠키를 지운다. 본문에 지금 비밀번호를 받는다 (A16). */
    @Operation(summary = "탈퇴")
    @DeleteMapping(path = "/api/v1/users/me", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Void> withdraw(
            @CurrentUser LoginUser user, @Valid @RequestBody WithdrawalRequest request) {
        withdrawalService.withdraw(user.id(), request.password());
        return ResponseEntity.noContent()
                .header(HttpHeaders.SET_COOKIE, RefreshTokenCookies.clear())
                .build();
    }
}
