package com.hackhu.hp.domain.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.hackhu.hp.global.auth.Role;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.http.HttpHeaders;
import org.springframework.test.web.servlet.ResultActions;

@ExtendWith(OutputCaptureExtension.class)
class TemporaryPasswordIntegrationTest extends AuthIntegrationTestSupport {
    private ResultActions reset(String actor, long target) throws Exception {
        return mockMvc.perform(
                post("/api/v1/admin/users/" + target + "/temporary-password")
                        .header(
                                HttpHeaders.AUTHORIZATION,
                                "Bearer " + loginOk(actor).accessToken()));
    }

    @ParameterizedTest
    @EnumSource(
            value = Role.class,
            names = {"STAFF", "ADMIN"})
    void 운영진은_운영진과_관리자를_초기화하지_못한다(Role role) throws Exception {
        createUser("staff@example.com", Role.STAFF);
        long id = createUser("other@example.com", role);
        reset("staff@example.com", id).andExpect(status().isForbidden());
    }

    @ParameterizedTest
    @EnumSource(
            value = Role.class,
            names = {"STAFF", "ADMIN"})
    void 대기_회원의_비밀번호를_초기화해도_승인되지는_않는다(Role role) throws Exception {
        createUser("operator@example.com", role);
        long id = createUser("pending@example.com", Role.PENDING);
        reset("operator@example.com", id).andExpect(status().isOk());
        assertThat(
                        count(
                                "SELECT count(*) FROM users WHERE id=? AND role='PENDING' AND must_change_password",
                                id))
                .isEqualTo(1);
    }

    @Test
    void 관리자도_본인에게_발급하지_못한다() throws Exception {
        long id = createUser("admin@example.com", Role.ADMIN);
        reset("admin@example.com", id).andExpect(status().isForbidden());
    }

    @Test
    void 발급하면_이전_로그인을_끊고_비밀번호_변경이_필요하다() throws Exception {
        createUser("staff@example.com", Role.STAFF);
        long id = createUser("member@example.com", Role.MEMBER);
        String session = loginOk("member@example.com").accessToken();
        reset("staff@example.com", id)
                .andExpect(status().isOk())
                .andExpect(
                        header().string(
                                        HttpHeaders.CACHE_CONTROL,
                                        org.hamcrest.Matchers.containsString("no-store")));
        memberApi(session).andExpect(status().isUnauthorized());
        assertThat(
                        count(
                                "SELECT count(*) FROM users WHERE id=? AND must_change_password AND temp_password_used_at IS NULL AND temp_password_expires_at > now() + interval '23 hours'",
                                id))
                .isEqualTo(1);
    }

    @Test
    void 실패한_발급도_결과_코드를_기록한다(CapturedOutput output) throws Exception {
        long staffId = createUser("staff@example.com", Role.STAFF);
        long adminId = createUser("admin@example.com", Role.ADMIN);
        long missing = adminId + 1000;

        reset("staff@example.com", missing).andExpect(status().isNotFound());
        reset("staff@example.com", adminId).andExpect(status().isForbidden());

        assertThat(output)
                .contains(
                        "임시 비밀번호 발급: actorId=%d, targetId=%d, result=AUTH_USER_NOT_FOUND"
                                .formatted(staffId, missing))
                .contains(
                        "임시 비밀번호 발급: actorId=%d, targetId=%d, result=FORBIDDEN"
                                .formatted(staffId, adminId));
    }
}
