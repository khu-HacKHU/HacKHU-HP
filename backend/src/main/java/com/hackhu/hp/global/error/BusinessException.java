package com.hackhu.hp.global.error;

import java.util.List;

/**
 * 예상 가능한 실패(권한 없음, 리소스 없음 등)를 알리는 예외. {@link GlobalExceptionHandler}가 {@link ErrorCode}에 맞는 응답으로
 * 바꾼다.
 */
public class BusinessException extends RuntimeException {

    private final ErrorCode errorCode;
    private final List<ErrorResponse.FieldError> errors;

    public BusinessException(ErrorCode errorCode) {
        this(errorCode, List.of());
    }

    /**
     * 칸별 사유를 함께 준다. Bean Validation으로 볼 수 없는 입력 규칙(예: 저장된 이메일과 비교)을 서비스에서 확인할 때 쓴다. 응답의 {@code
     * errors}에 실린다 (docs/conventions/api.md 3절).
     */
    public BusinessException(ErrorCode errorCode, List<ErrorResponse.FieldError> errors) {
        super(errorCode.code());
        this.errorCode = errorCode;
        this.errors = List.copyOf(errors);
    }

    public ErrorCode getErrorCode() {
        return errorCode;
    }

    public List<ErrorResponse.FieldError> getErrors() {
        return errors;
    }
}
