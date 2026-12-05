package com.hackhu.hp.domain.user.dto.validation;

import com.hackhu.hp.domain.user.dto.PasswordChangeRequest;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;

public class NewPasswordDiffersValidator
        implements ConstraintValidator<NewPasswordDiffers, PasswordChangeRequest> {

    @Override
    public boolean isValid(PasswordChangeRequest request, ConstraintValidatorContext context) {
        // 비었으면 @NotBlank가 사유를 낸다. 둘 다 비었을 때 "같음"까지 겹쳐 나가지 않게 한다.
        if (request == null
                || isBlank(request.currentPassword())
                || isBlank(request.newPassword())) {
            return true;
        }
        if (!request.newPassword().equals(request.currentPassword())) {
            return true;
        }
        // 클래스 단위 검사지만 프론트엔드가 칸별로 표시하도록 newPassword 칸의 사유로 낸다.
        context.disableDefaultConstraintViolation();
        context.buildConstraintViolationWithTemplate(context.getDefaultConstraintMessageTemplate())
                .addPropertyNode("newPassword")
                .addConstraintViolation();
        return false;
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}
