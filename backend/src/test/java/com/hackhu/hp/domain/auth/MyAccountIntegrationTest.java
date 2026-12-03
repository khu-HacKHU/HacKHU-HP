package com.hackhu.hp.domain.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.hackhu.hp.domain.user.service.UserQueryService;
import com.hackhu.hp.global.auth.Role;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import javax.sql.DataSource;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;

/**
 * 내 정보 조회, 비밀번호 변경, 탈퇴를 실제 토큰, 필터, DB로 확인한다 (4-2-7~9, 5-2-3, 5-2-4, 6-RELEASE-TEST-CASES.md 6-16).
 */
@ExtendWith(OutputCaptureExtension.class)
class MyAccountIntegrationTest extends AuthIntegrationTestSupport {

    private static final String EMAIL = "member@example.com";
    private static final String NEW_PASSWORD = "new-correct-horse-battery";
    private static final long LOCK_WAIT_TIMEOUT_MILLIS = 10_000;

    @Autowired DataSource dataSource;
    @Autowired UserQueryService userQueryService;

    // post는 users를 참조하므로 먼저 지워야 다음 테스트의 준비(DELETE FROM users)가 실패하지 않는다.
    @AfterEach
    void removePosts() {
        jdbc.update("DELETE FROM post");
    }

    private ResultActions me(String token) throws Exception {
        return mockMvc.perform(
                get("/api/v1/users/me").header(HttpHeaders.AUTHORIZATION, "Bearer " + token));
    }

    private ResultActions changePassword(String token, String current, String next)
            throws Exception {
        return changePasswordWithBody(
                token,
                """
                {"currentPassword": "%s", "newPassword": "%s"}
                """
                        .formatted(current, next));
    }

    private ResultActions changePasswordWithBody(String token, String body) throws Exception {
        return mockMvc.perform(
                put("/api/v1/users/me/password")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body));
    }

    private ResultActions withdraw(String token, String password) throws Exception {
        return withdrawWithBody(token, "{\"password\": \"%s\"}".formatted(password));
    }

    private ResultActions withdrawWithBody(String token, String body) throws Exception {
        return mockMvc.perform(
                delete("/api/v1/users/me")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body));
    }

    private Map<String, Object> userRow(long id) {
        return jdbc.queryForMap(
                """
                SELECT email, name, password_hash, role, must_change_password,
                       temp_password_expires_at, temp_password_used_at, withdrawn_at
                  FROM users WHERE id = ?
                """,
                id);
    }

    private boolean withdrawn(long id) {
        return userRow(id).get("withdrawn_at") != null;
    }

    private int sessionsOf(long userId) {
        return count("SELECT count(*) FROM login_sessions WHERE user_id = ?", userId);
    }

    private int activeSessionsOf(long userId) {
        return count(
                "SELECT count(*) FROM login_sessions WHERE user_id = ? AND revoked_at IS NULL",
                userId);
    }

    private int activeAdmins() {
        return count("SELECT count(*) FROM users WHERE role = 'ADMIN' AND withdrawn_at IS NULL");
    }

    @Nested
    class 내_정보_조회 {

        @ParameterizedTest
        @EnumSource(Role.class)
        void 본인의_정보를_준다_MI1(Role role) throws Exception {
            long id = createUser(EMAIL, role);
            String token = loginOk(EMAIL).accessToken();

            me(token)
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.id").value(id))
                    .andExpect(jsonPath("$.email").value(EMAIL))
                    .andExpect(jsonPath("$.name").value("홍길동"))
                    .andExpect(jsonPath("$.role").value(role.name()))
                    .andExpect(jsonPath("$.mustChangePassword").value(false))
                    .andExpect(jsonPath("$.createdAt").isNotEmpty())
                    .andExpect(jsonPath("$.passwordHash").doesNotExist())
                    .andExpect(jsonPath("$.approvedAt").doesNotExist());
        }

        @Test
        void 비밀번호_변경_필요_상태에서도_부를_수_있다_MI2() throws Exception {
            long id = createUser(EMAIL, Role.MEMBER);
            issueTemporaryPassword(id, "temporary-pass-1", "24 hours");
            String token = accessTokenOf(login(EMAIL, "temporary-pass-1").andReturn());

            me(token)
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.mustChangePassword").value(true));
        }

        @Test
        void 로그인하지_않으면_401_MI3() throws Exception {
            mockMvc.perform(get("/api/v1/users/me"))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        }
    }

    @Nested
    class 비밀번호_변경 {

        @Test
        void 바꾸면_로그인_응답과_새_쿠키를_주고_모든_이전_세션이_폐기된다_PC1_T3_T4() throws Exception {
            long id = createUser(EMAIL, Role.MEMBER);
            LoggedIn thisDevice = loginOk(EMAIL);
            LoggedIn otherDevice = loginOk(EMAIL);

            MvcResult result =
                    changePassword(thisDevice.accessToken(), PASSWORD, NEW_PASSWORD)
                            .andExpect(status().isOk())
                            .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                            .andExpect(jsonPath("$.tokenType").value("Bearer"))
                            .andExpect(jsonPath("$.expiresIn").isNumber())
                            .andExpect(jsonPath("$.user.id").value(id))
                            .andExpect(jsonPath("$.user.mustChangePassword").value(false))
                            .andReturn();
            String newAccess = accessTokenOf(result);
            String newCookie = refreshCookieOf(result);
            assertThat(setCookieHeader(result))
                    .contains("HttpOnly")
                    .contains("Path=/api/v1/auth")
                    .contains("SameSite=Strict");

            // T3: 같은 초에 발급된 토큰도 세션 폐기로 거부된다.
            memberApi(thisDevice.accessToken()).andExpect(status().isUnauthorized());
            memberApi(otherDevice.accessToken()).andExpect(status().isUnauthorized());
            refresh(otherDevice.refreshCookie()).andExpect(status().isUnauthorized());
            // T4
            memberApi(newAccess).andExpect(status().isOk());
            refresh(newCookie).andExpect(status().isOk());
            assertThat(activeSessionsOf(id)).isEqualTo(1);
            assertThat(
                            count(
                                    "SELECT count(*) FROM login_sessions WHERE user_id = ? AND revoke_reason = 'PASSWORD_CHANGED'",
                                    id))
                    .isEqualTo(2);

            login(EMAIL, PASSWORD).andExpect(status().isUnauthorized());
            login(EMAIL, NEW_PASSWORD).andExpect(status().isOk());
        }

        @Test
        void 지금_비밀번호가_틀리면_400이고_아무것도_바뀌지_않는다_PC2() throws Exception {
            long id = createUser(EMAIL, Role.MEMBER);
            LoggedIn loggedIn = loginOk(EMAIL);
            Object hashBefore = userRow(id).get("password_hash");

            changePassword(loggedIn.accessToken(), "wrong-password-1", NEW_PASSWORD)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("AUTH_WRONG_PASSWORD"))
                    .andExpect(jsonPath("$.message").value("지금 비밀번호가 올바르지 않습니다."));

            assertThat(userRow(id).get("password_hash")).isEqualTo(hashBefore);
            memberApi(loggedIn.accessToken()).andExpect(status().isOk());
            assertThat(activeSessionsOf(id)).isEqualTo(1);
        }

        @Test
        void 지금_비밀번호가_72바이트를_넘으면_틀린_것으로_보고_500이_아니다_PC2() throws Exception {
            createUser(EMAIL, Role.MEMBER);
            String token = loginOk(EMAIL).accessToken();

            changePassword(token, "가".repeat(30), NEW_PASSWORD)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("AUTH_WRONG_PASSWORD"));
        }

        @ParameterizedTest
        @CsvSource(
                delimiter = '|',
                value = {
                    "''|new-correct-horse|currentPassword|지금 비밀번호를 입력해주세요.",
                    "correct-horse-battery|''|newPassword|새 비밀번호를 입력해주세요.",
                    "correct-horse-battery|short|newPassword|비밀번호는 10자 이상 64자 이하로 입력해주세요.",
                    "correct-horse-battery|correct-horse-battery|newPassword|새 비밀번호는 지금 비밀번호와 다르게 입력해주세요."
                })
        void 규칙에_맞지_않으면_400과_칸별_사유_PC3(String current, String next, String field, String reason)
                throws Exception {
            long id = createUser(EMAIL, Role.MEMBER);
            String token = loginOk(EMAIL).accessToken();
            Object hashBefore = userRow(id).get("password_hash");

            changePassword(token, current, next)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("INVALID_INPUT"))
                    .andExpect(jsonPath("$.errors[0].field").value(field))
                    .andExpect(jsonPath("$.errors[0].reason").value(reason));

            assertThat(userRow(id).get("password_hash")).isEqualTo(hashBefore);
        }

        @Test
        void 새_비밀번호가_이메일과_같으면_대소문자와_상관없이_400_PC3() throws Exception {
            long id = createUser("longer-member@example.com", Role.MEMBER);
            String token = loginOk("longer-member@example.com").accessToken();
            Object hashBefore = userRow(id).get("password_hash");

            changePassword(token, PASSWORD, "Longer-Member@Example.com")
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("INVALID_INPUT"))
                    .andExpect(jsonPath("$.errors[0].field").value("newPassword"))
                    .andExpect(jsonPath("$.errors[0].reason").value("비밀번호는 이메일과 다르게 입력해주세요."));

            assertThat(userRow(id).get("password_hash")).isEqualTo(hashBefore);
            memberApi(token).andExpect(status().isOk());
        }

        @Test
        void 본문이_JSON이_아니면_415이고_깨졌으면_400_PC3() throws Exception {
            createUser(EMAIL, Role.MEMBER);
            String token = loginOk(EMAIL).accessToken();

            mockMvc.perform(
                            put("/api/v1/users/me/password")
                                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                                    .contentType(MediaType.TEXT_PLAIN)
                                    .content("currentPassword=x"))
                    .andExpect(status().isUnsupportedMediaType());
            changePasswordWithBody(token, "{\"currentPassword\": ")
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("INVALID_INPUT"));
        }

        @Test
        void 임시_비밀번호로_로그인한_뒤_바꾸면_변경_필요_상태가_풀린다_PC4() throws Exception {
            long id = createUser(EMAIL, Role.MEMBER);
            issueTemporaryPassword(id, "temporary-pass-1", "24 hours");
            String token = accessTokenOf(login(EMAIL, "temporary-pass-1").andReturn());
            memberApi(token).andExpect(status().isForbidden());

            MvcResult result =
                    changePassword(token, "temporary-pass-1", NEW_PASSWORD)
                            .andExpect(status().isOk())
                            .andExpect(jsonPath("$.user.mustChangePassword").value(false))
                            .andReturn();

            Map<String, Object> row = userRow(id);
            assertThat(row.get("must_change_password")).isEqualTo(false);
            assertThat(row.get("temp_password_expires_at")).isNull();
            assertThat(row.get("temp_password_used_at")).isNull();
            memberApi(accessTokenOf(result)).andExpect(status().isOk());
            // 임시 비밀번호 기록이 비었으므로 새 비밀번호로는 일반 로그인 경로를 쓴다.
            login(EMAIL, NEW_PASSWORD).andExpect(status().isOk());
        }

        @Test
        void 승인_대기_회원도_바꿀_수_있다_PC5() throws Exception {
            createUser(EMAIL, Role.PENDING);
            String token = loginOk(EMAIL).accessToken();

            changePassword(token, PASSWORD, NEW_PASSWORD)
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.user.role").value("PENDING"));
        }

        @Test
        void 로그인하지_않으면_401_PC6() throws Exception {
            long id = createUser(EMAIL, Role.MEMBER);
            Object hashBefore = userRow(id).get("password_hash");

            mockMvc.perform(
                            put("/api/v1/users/me/password")
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(
                                            "{\"currentPassword\": \"%s\", \"newPassword\": \"%s\"}"
                                                    .formatted(PASSWORD, NEW_PASSWORD)))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

            assertThat(userRow(id).get("password_hash")).isEqualTo(hashBefore);
        }
    }

    @Nested
    class 탈퇴 {

        @Test
        void 비밀번호가_없거나_틀리면_400이고_계정이_그대로다_W1() throws Exception {
            long id = createUser(EMAIL, Role.MEMBER);
            String token = loginOk(EMAIL).accessToken();

            withdrawWithBody(token, "{}")
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("INVALID_INPUT"))
                    .andExpect(jsonPath("$.errors[0].field").value("password"))
                    .andExpect(jsonPath("$.errors[0].reason").value("비밀번호를 입력해주세요."));
            withdraw(token, "wrong-password-1")
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("AUTH_WRONG_PASSWORD"));

            assertThat(withdrawn(id)).isFalse();
            assertThat(userRow(id).get("email")).isEqualTo(EMAIL);
            memberApi(token).andExpect(status().isOk());
        }

        @Test
        void 맞는_비밀번호면_익명화하고_모든_토큰을_무효로_한다_W2_T7() throws Exception {
            long id = createUser(EMAIL, Role.MEMBER);
            LoggedIn thisDevice = loginOk(EMAIL);
            LoggedIn otherDevice = loginOk(EMAIL);

            MvcResult result =
                    withdraw(thisDevice.accessToken(), PASSWORD)
                            .andExpect(status().isNoContent())
                            .andReturn();

            assertThat(setCookieHeader(result))
                    .startsWith("refresh_token=;")
                    .contains("Max-Age=0")
                    .contains("Path=/api/v1/auth");
            Map<String, Object> row = userRow(id);
            assertThat(row.get("email")).isNull();
            assertThat(row.get("name")).isNull();
            assertThat(row.get("password_hash")).isNull();
            assertThat(row.get("withdrawn_at")).isNotNull();
            assertThat(sessionsOf(id)).isZero();
            assertThat(count("SELECT count(*) FROM refresh_tokens")).isZero();

            memberApi(thisDevice.accessToken()).andExpect(status().isUnauthorized());
            memberApi(otherDevice.accessToken()).andExpect(status().isUnauthorized());
            refresh(thisDevice.refreshCookie()).andExpect(status().isUnauthorized());
            refresh(otherDevice.refreshCookie()).andExpect(status().isUnauthorized());
            login(EMAIL, PASSWORD).andExpect(status().isUnauthorized());
        }

        @Test
        void 탈퇴한_사람의_글은_남고_작성자_이름은_빠진다_W4() throws Exception {
            long id = createUser(EMAIL, Role.MEMBER);
            String token = loginOk(EMAIL).accessToken();
            long postId =
                    jdbc.queryForObject(
                            "INSERT INTO post (board_type, title, content, author_id) VALUES ('FREE', '제목', '본문', ?) RETURNING id",
                            Long.class,
                            id);
            assertThat(userQueryService.findDisplayNames(List.of(id))).containsEntry(id, "홍길동");

            withdraw(token, PASSWORD).andExpect(status().isNoContent());

            assertThat(
                            count(
                                    "SELECT count(*) FROM post WHERE id = ? AND author_id = ?",
                                    postId,
                                    id))
                    .isEqualTo(1);
            // 게시판은 맵에 없는 작성자를 name null로 주고, 프론트엔드가 "탈퇴한 회원"으로 보여 준다 (board 4-2).
            assertThat(userQueryService.findDisplayNames(List.of(id))).isEmpty();
        }

        @Test
        void 탈퇴한_이메일로_다시_가입할_수_있다_W4() throws Exception {
            createUser(EMAIL, Role.MEMBER);
            String token = loginOk(EMAIL).accessToken();

            withdraw(token, PASSWORD).andExpect(status().isNoContent());

            long again = createUser(EMAIL, Role.PENDING);
            assertThat(userRow(again).get("email")).isEqualTo(EMAIL);
        }

        @Test
        void 마지막_활성_관리자는_탈퇴할_수_없다_W3() throws Exception {
            long admin = createUser("admin@example.com", Role.ADMIN);
            long withdrawnAdmin = createUser("old-admin@example.com", Role.ADMIN);
            jdbc.update(
                    "UPDATE users SET email = NULL, name = NULL, password_hash = NULL, withdrawn_at = now() WHERE id = ?",
                    withdrawnAdmin);
            String token = loginOk("admin@example.com").accessToken();

            withdraw(token, PASSWORD)
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("AUTH_LAST_ADMIN"));

            assertThat(withdrawn(admin)).isFalse();
            memberApi(token).andExpect(status().isOk());
        }

        @Test
        void 다른_활성_관리자가_있으면_관리자도_탈퇴한다_W3() throws Exception {
            long admin = createUser("admin@example.com", Role.ADMIN);
            createUser("other-admin@example.com", Role.ADMIN);
            String token = loginOk("admin@example.com").accessToken();

            withdraw(token, PASSWORD).andExpect(status().isNoContent());

            assertThat(withdrawn(admin)).isTrue();
            assertThat(activeAdmins()).isEqualTo(1);
        }

        @Test
        void 승인_대기_회원도_탈퇴한다_W5() throws Exception {
            long id = createUser(EMAIL, Role.PENDING);
            String token = loginOk(EMAIL).accessToken();

            withdraw(token, PASSWORD).andExpect(status().isNoContent());

            assertThat(withdrawn(id)).isTrue();
        }

        @Test
        void 비밀번호_변경_필요_상태면_403이고_계정이_그대로다_W5() throws Exception {
            long id = createUser(EMAIL, Role.MEMBER);
            issueTemporaryPassword(id, "temporary-pass-1", "24 hours");
            String token = accessTokenOf(login(EMAIL, "temporary-pass-1").andReturn());

            withdraw(token, "temporary-pass-1")
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("AUTH_PASSWORD_CHANGE_REQUIRED"));

            assertThat(withdrawn(id)).isFalse();
        }

        @Test
        void 로그인하지_않았거나_본문이_JSON이_아니면_거부한다_W5() throws Exception {
            long id = createUser(EMAIL, Role.MEMBER);
            String token = loginOk(EMAIL).accessToken();

            mockMvc.perform(
                            delete("/api/v1/users/me")
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content("{\"password\": \"%s\"}".formatted(PASSWORD)))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
            mockMvc.perform(
                            delete("/api/v1/users/me")
                                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                    .andExpect(status().isUnsupportedMediaType());

            assertThat(withdrawn(id)).isFalse();
        }
    }

    @Nested
    class 요청_횟수_제한 {

        @Test
        void 비밀번호_변경과_탈퇴에서_합쳐_11번_틀리면_429_L7() throws Exception {
            long id = createUser(EMAIL, Role.MEMBER);
            String token = loginOk(EMAIL).accessToken();

            for (int i = 0; i < 5; i++) {
                changePassword(token, "wrong-password-1", NEW_PASSWORD)
                        .andExpect(status().isBadRequest());
                withdraw(token, "wrong-password-1").andExpect(status().isBadRequest());
            }

            withdraw(token, PASSWORD)
                    .andExpect(status().isTooManyRequests())
                    .andExpect(jsonPath("$.code").value("TOO_MANY_REQUESTS"))
                    .andExpect(header().exists(HttpHeaders.RETRY_AFTER));
            changePassword(token, PASSWORD, NEW_PASSWORD).andExpect(status().isTooManyRequests());
            assertThat(withdrawn(id)).isFalse();
        }

        @Test
        void 맞힌_시도와_입력_검증_실패는_세지_않는다_L7() throws Exception {
            createUser(EMAIL, Role.MEMBER);
            String token = loginOk(EMAIL).accessToken();

            for (int i = 0; i < 9; i++) {
                changePassword(token, "wrong-password-1", NEW_PASSWORD)
                        .andExpect(status().isBadRequest());
            }
            for (int i = 0; i < 5; i++) {
                changePassword(token, PASSWORD, "short").andExpect(status().isBadRequest());
                changePassword(token, PASSWORD, EMAIL).andExpect(status().isBadRequest());
            }

            changePassword(token, PASSWORD, NEW_PASSWORD).andExpect(status().isOk());
        }

        @Test
        void 한_사람의_한도가_다른_사람을_막지_않는다_L7() throws Exception {
            createUser(EMAIL, Role.MEMBER);
            createUser("other@example.com", Role.MEMBER);
            String token = loginOk(EMAIL).accessToken();
            String otherToken = loginOk("other@example.com").accessToken();

            for (int i = 0; i < 11; i++) {
                withdraw(token, "wrong-password-1");
            }

            changePassword(otherToken, PASSWORD, NEW_PASSWORD).andExpect(status().isOk());
        }
    }

    @Nested
    class 기록 {

        @Test
        void 결과를_사용자_ID로_남기고_개인정보와_비밀번호는_남기지_않는다_MA1(CapturedOutput output) throws Exception {
            long member = createUser("member-log@example.com", Role.MEMBER);
            long admin = createUser("admin-log@example.com", Role.ADMIN);
            String memberToken = loginOk("member-log@example.com").accessToken();
            String adminToken = loginOk("admin-log@example.com").accessToken();

            changePassword(memberToken, "wrong-password-1", NEW_PASSWORD)
                    .andExpect(status().isBadRequest());
            withdraw(adminToken, PASSWORD).andExpect(status().isConflict());
            String newToken =
                    accessTokenOf(
                            changePassword(memberToken, PASSWORD, NEW_PASSWORD)
                                    .andExpect(status().isOk())
                                    .andReturn());
            withdraw(newToken, NEW_PASSWORD).andExpect(status().isNoContent());

            assertThat(output)
                    .contains("지금 비밀번호 확인 실패: userId=" + member)
                    .contains("비밀번호 변경: userId=%d, result=CHANGED".formatted(member))
                    .contains("탈퇴: userId=%d, role=ADMIN, result=LAST_ADMIN".formatted(admin))
                    .contains("탈퇴: userId=%d, role=MEMBER, result=WITHDRAWN".formatted(member))
                    .doesNotContain("member-log@example.com")
                    .doesNotContain("admin-log@example.com")
                    .doesNotContain(NEW_PASSWORD)
                    .doesNotContain("wrong-password-1");
        }
    }

    @Nested
    class 동시성 {

        // 사용자 행을 잠가 두 요청이 같은 지점에서 기다리게 한 뒤 함께 풀어 준다. 먼저 끝나는 쪽은 매번 달라진다.
        @RepeatedTest(3)
        void 같은_지금_비밀번호로_동시에_바꾸면_하나만_성공한다_CC4() throws Exception {
            long id = createUser(EMAIL, Role.MEMBER);
            String deviceA = loginOk(EMAIL).accessToken();
            String deviceB = loginOk(EMAIL).accessToken();

            List<MvcResult> results =
                    runWhileRowLocked(
                            id,
                            () ->
                                    changePassword(deviceA, PASSWORD, "first-new-password")
                                            .andReturn(),
                            () ->
                                    changePassword(deviceB, PASSWORD, "second-new-password")
                                            .andReturn());

            assertThat(results)
                    .extracting(r -> r.getResponse().getStatus())
                    .containsExactlyInAnyOrder(200, 400);
            assertThat(activeSessionsOf(id)).isEqualTo(1);
        }

        @RepeatedTest(3)
        void 로그인과_비밀번호_변경이_겹쳐도_옛_비밀번호의_세션이_남지_않는다_CC2() throws Exception {
            long id = createUser(EMAIL, Role.MEMBER);
            String token = loginOk(EMAIL).accessToken();

            List<MvcResult> results =
                    runWhileRowLocked(
                            id,
                            () -> changePassword(token, PASSWORD, NEW_PASSWORD).andReturn(),
                            () -> login(EMAIL, PASSWORD).andReturn());

            assertThat(results.get(0).getResponse().getStatus()).isEqualTo(200);
            // 로그인이 먼저면 그 세션은 변경으로 폐기되고, 변경이 먼저면 로그인이 401이다. 어느 쪽이든 살아 있는 세션은 변경이 만든 하나다.
            assertThat(results.get(1).getResponse().getStatus()).isIn(200, 401);
            assertThat(activeSessionsOf(id)).isEqualTo(1);
            memberApi(accessTokenOf(results.get(0))).andExpect(status().isOk());
        }

        @RepeatedTest(3)
        void 관리자_둘_중_하나는_탈퇴하고_하나는_자기_역할을_내리면_하나만_성공한다_CC7() throws Exception {
            long adminA = createUser("a@example.com", Role.ADMIN);
            long adminB = createUser("b@example.com", Role.ADMIN);
            String tokenA = loginOk("a@example.com").accessToken();
            String tokenB = loginOk("b@example.com").accessToken();

            List<MvcResult> results =
                    runWhileRowLocked(
                            Math.min(adminA, adminB),
                            () -> withdraw(tokenA, PASSWORD).andReturn(),
                            () -> changeRole(tokenB, adminB, "MEMBER").andReturn());

            assertThat(results)
                    .extracting(r -> r.getResponse().getStatus())
                    .containsExactlyInAnyOrder(204, 409)
                    .doesNotContain(200);
            MvcResult rejected =
                    results.stream()
                            .filter(r -> r.getResponse().getStatus() == 409)
                            .findFirst()
                            .orElseThrow();
            assertThat(rejected.getResponse().getContentAsString()).contains("AUTH_LAST_ADMIN");
            assertThat(activeAdmins()).isEqualTo(1);
        }

        @Test
        void 탈퇴_도중_승격되고_관리자가_내려가면_마지막_관리자로_409_CC13() throws Exception {
            long adminA = createUser("a@example.com", Role.ADMIN);
            long memberX = createUser("x@example.com", Role.MEMBER);
            String tokenX = loginOk("x@example.com").accessToken();

            MvcResult result;
            try (ExecutorService executor = Executors.newSingleThreadExecutor()) {
                Future<MvcResult> future;
                try (Connection holder = dataSource.getConnection()) {
                    holder.setAutoCommit(false);
                    // 커밋 전이라 X의 탈퇴는 MEMBER로 읽고 비관리자 경로의 갱신에서 기다린다.
                    setRole(holder, memberX, "ADMIN");
                    setRole(holder, adminA, "MEMBER");
                    future = executor.submit(() -> withdraw(tokenX, PASSWORD).andReturn());
                    awaitBlockedBackends(1);
                    holder.commit();
                }
                result = future.get(30, TimeUnit.SECONDS);
            }

            assertThat(result.getResponse().getStatus()).isEqualTo(409);
            assertThat(result.getResponse().getContentAsString()).contains("AUTH_LAST_ADMIN");
            assertThat(withdrawn(memberX)).isFalse();
            assertThat(activeAdmins()).isEqualTo(1);
        }

        @Test
        void 탈퇴가_관리자_잠금을_잡은_사이_다른_관리자가_내려가려_하면_기다린_뒤_409_CC14() throws Exception {
            long adminA = createUser("a@example.com", Role.ADMIN);
            long adminX = createUser("x@example.com", Role.ADMIN);
            String tokenA = loginOk("a@example.com").accessToken();
            String tokenX = loginOk("x@example.com").accessToken();

            List<MvcResult> results =
                    runWhileRowLocked(
                            adminA,
                            () -> withdraw(tokenX, PASSWORD).andReturn(),
                            () -> changeRole(tokenA, adminA, "MEMBER").andReturn());

            assertThat(results.get(0).getResponse().getStatus()).isEqualTo(204);
            assertThat(results.get(1).getResponse().getStatus()).isEqualTo(409);
            assertThat(results.get(1).getResponse().getContentAsString())
                    .contains("AUTH_LAST_ADMIN");
            assertThat(withdrawn(adminX)).isTrue();
            assertThat(activeAdmins()).isEqualTo(1);
        }

        private ResultActions changeRole(String token, long targetId, String role)
                throws Exception {
            return mockMvc.perform(
                    put("/api/v1/admin/users/{userId}/role", targetId)
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"role\": \"%s\"}".formatted(role)));
        }

        // 행을 잠근 채 요청을 차례로 보내고, 보낸 순서대로 잠금에서 기다리는 것을 확인한 뒤 잠금을 푼다. 결과는 보낸 순서다.
        private List<MvcResult> runWhileRowLocked(long lockedId, Request first, Request second)
                throws Exception {
            try (ExecutorService executor = Executors.newFixedThreadPool(2)) {
                List<Future<MvcResult>> futures = new ArrayList<>();
                try (Connection holder = dataSource.getConnection()) {
                    holder.setAutoCommit(false);
                    lockRow(holder, lockedId);
                    futures.add(executor.submit(first::send));
                    awaitBlockedBackends(1);
                    futures.add(executor.submit(second::send));
                    awaitBlockedBackends(2);
                    holder.commit();
                }
                List<MvcResult> results = new ArrayList<>();
                for (Future<MvcResult> future : futures) {
                    results.add(future.get(30, TimeUnit.SECONDS));
                }
                return results;
            }
        }

        private void lockRow(Connection connection, long id) throws Exception {
            try (PreparedStatement statement =
                    connection.prepareStatement("SELECT id FROM users WHERE id = ? FOR UPDATE")) {
                statement.setLong(1, id);
                try (ResultSet ignored = statement.executeQuery()) {
                    // 잠금만 잡는다.
                }
            }
        }

        private void setRole(Connection connection, long id, String role) throws Exception {
            try (PreparedStatement statement =
                    connection.prepareStatement("UPDATE users SET role = ? WHERE id = ?")) {
                statement.setString(1, role);
                statement.setLong(2, id);
                statement.executeUpdate();
            }
        }

        // 요청들이 행 잠금에서 실제로 기다릴 때까지 본다. 시간으로 맞추지 않아 순서가 흔들리지 않는다.
        private void awaitBlockedBackends(int expected) throws Exception {
            long deadline = System.currentTimeMillis() + LOCK_WAIT_TIMEOUT_MILLIS;
            while (System.currentTimeMillis() < deadline) {
                int blocked =
                        count(
                                """
                                SELECT count(*)
                                  FROM pg_stat_activity
                                 WHERE datname = current_database()
                                   AND wait_event_type = 'Lock'
                                """);
                if (blocked >= expected) {
                    return;
                }
                Thread.sleep(10);
            }
            throw new AssertionError("요청이 잠금에서 기다리지 않음: " + expected);
        }
    }

    @FunctionalInterface
    private interface Request {
        MvcResult send() throws Exception;
    }
}
