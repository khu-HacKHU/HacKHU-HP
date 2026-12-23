package com.hackhu.hp.domain.gallery.dto;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/** 업로드 주소 발급 요청의 개수 제한 (docs/spec/gallery/backend/5-3 5-3-2). */
class UploadUrlRequestTest {

    private static ValidatorFactory factory;
    private static Validator validator;

    @BeforeAll
    static void setUp() {
        factory = Validation.buildDefaultValidatorFactory();
        validator = factory.getValidator();
    }

    @AfterAll
    static void tearDown() {
        factory.close();
    }

    private static Set<String> violatedFields(UploadUrlRequest request) {
        return validator.validate(request).stream()
                .map(violation -> violation.getPropertyPath().toString())
                .collect(Collectors.toSet());
    }

    private static List<UploadUrlRequest.FileSpec> files(int count) {
        return Stream.generate(() -> new UploadUrlRequest.FileSpec("image/jpeg", 1024))
                .limit(count)
                .toList();
    }

    @Test
    void 사진이_없으면_거부한다() {
        assertEquals(
                Set.of("files"), violatedFields(new UploadUrlRequest(Collections.emptyList())));
    }

    @Test
    void 사진_목록_자체가_없으면_거부한다() {
        assertEquals(Set.of("files"), violatedFields(new UploadUrlRequest(null)));
    }

    @Test
    void 사진_한_칸이_비어_있으면_거부한다() {
        UploadUrlRequest request =
                new UploadUrlRequest(Arrays.asList((UploadUrlRequest.FileSpec) null));

        assertEquals(Set.of("files[0].<list element>"), violatedFields(request));
    }

    @Test
    void 사진이_스물한_장이면_거부한다() {
        assertEquals(Set.of("files"), violatedFields(new UploadUrlRequest(files(21))));
    }

    @Test
    void 사진이_스무_장이면_통과한다() {
        assertTrue(violatedFields(new UploadUrlRequest(files(20))).isEmpty());
    }

    @Test
    void 형식이_비면_거부한다() {
        UploadUrlRequest request =
                new UploadUrlRequest(List.of(new UploadUrlRequest.FileSpec("  ", 1024)));

        assertEquals(Set.of("files[0].contentType"), violatedFields(request));
    }

    @Test
    void 크기가_영이거나_음수면_거부한다() {
        UploadUrlRequest request =
                new UploadUrlRequest(List.of(new UploadUrlRequest.FileSpec("image/jpeg", 0)));

        assertEquals(Set.of("files[0].size"), violatedFields(request));
    }
}
