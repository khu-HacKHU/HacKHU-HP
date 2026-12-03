package com.hackhu.hp.domain.user.service;

import com.hackhu.hp.domain.user.dto.MyInfoResponse;
import com.hackhu.hp.domain.user.repository.UserRepository;
import com.hackhu.hp.global.error.BusinessException;
import com.hackhu.hp.global.error.CommonErrorCode;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 내 정보 조회 (docs/spec/auth/backend/4-2-INTERACTION-CONTRACT.md 4-2-7). */
@Service
@RequiredArgsConstructor
public class MyInfoService {

    private final UserRepository userRepository;

    /**
     * @throws BusinessException 토큰을 검증한 직후 탈퇴했으면 {@code UNAUTHORIZED}. 필터가 탈퇴한 계정을 401로 막는 것과 같다
     *     (5-3-5)
     */
    @Transactional(readOnly = true)
    public MyInfoResponse getMyInfo(long userId) {
        return userRepository
                .findById(userId)
                .filter(user -> user.getWithdrawnAt() == null)
                .map(MyInfoResponse::from)
                .orElseThrow(() -> new BusinessException(CommonErrorCode.UNAUTHORIZED));
    }
}
