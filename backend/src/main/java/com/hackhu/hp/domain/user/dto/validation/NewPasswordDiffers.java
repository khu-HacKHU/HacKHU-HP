package com.hackhu.hp.domain.user.dto.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * 새 비밀번호가 지금 비밀번호와 같으면 거부한다 (docs/spec/auth/backend/4-2-INTERACTION-CONTRACT.md 4-2-8).
 *
 * <p>비밀번호 변경 요청에 붙이고, 사유는 {@code newPassword} 칸에 담는다. 대소문자를 구분해 비교한다. 비밀번호는 대소문자가 다르면 다른 값이다.
 */
@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = NewPasswordDiffersValidator.class)
public @interface NewPasswordDiffers {

    String message() default "새 비밀번호는 지금 비밀번호와 다르게 입력해주세요.";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}
