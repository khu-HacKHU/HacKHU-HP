package com.hackhu.hp.domain.user.controller;

import com.hackhu.hp.domain.user.dto.TemporaryPasswordResponse;
import com.hackhu.hp.domain.user.service.TemporaryPasswordService;
import com.hackhu.hp.global.auth.CurrentUser;
import com.hackhu.hp.global.auth.LoginUser;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class TemporaryPasswordController {
    private final TemporaryPasswordService service;

    @PostMapping("/api/v1/admin/users/{userId}/temporary-password")
    public ResponseEntity<TemporaryPasswordResponse> issue(
            @PathVariable long userId, @CurrentUser LoginUser user) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(service.issue(user.id(), userId));
    }
}
