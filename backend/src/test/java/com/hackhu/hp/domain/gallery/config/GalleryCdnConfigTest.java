package com.hackhu.hp.domain.gallery.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.hackhu.hp.domain.gallery.service.CloudFrontPhotoUrlResolver;
import com.hackhu.hp.domain.gallery.service.PhotoUrlResolver;
import com.hackhu.hp.global.storage.PresignedUrlService;
import com.hackhu.hp.global.storage.UploadPurpose;
import com.hackhu.hp.global.storage.UploadRecord;
import com.hackhu.hp.global.storage.UploadRecordRepository;
import java.net.URI;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

class GalleryCdnConfigTest {

    private static final String DEFAULT_CDN = "https://cdn.local.invalid";
    private static final String ENDPOINT = "http://localhost:9000";

    private final PresignedUrlService storage = mock(PresignedUrlService.class);
    private final UploadRecordRepository uploads = mock(UploadRecordRepository.class);

    @Test
    void local에서_기본_CDN이고_엔드포인트가_있으면_S3_서명_주소를_쓴다() throws Exception {
        UploadRecord record =
                UploadRecord.issue(1L, UploadPurpose.GALLERY, "image/png", 10, Instant.now());
        when(uploads.findByObjectKey("gallery/1")).thenReturn(Optional.of(record));
        when(storage.presignPhoto(any(), any(), any()))
                .thenReturn(URI.create("http://localhost:9000/b/gallery/1").toURL());

        String url = resolver("local", DEFAULT_CDN, "bucket", ENDPOINT).resolve("gallery/1");

        assertThat(url).isEqualTo("http://localhost:9000/b/gallery/1");
        verify(storage).presignPhoto("gallery/1", "image/png", Duration.ofHours(1));
    }

    @Test
    void 엔드포인트가_없으면_CloudFront를_쓴다() {
        assertThat(resolver("local", DEFAULT_CDN, "bucket", null))
                .isInstanceOf(CloudFrontPhotoUrlResolver.class);
    }

    @Test
    void 실제_CDN을_지정하면_엔드포인트가_있어도_CloudFront를_쓴다() {
        assertThat(resolver("local", "https://d1.cloudfront.net", "bucket", ENDPOINT))
                .isInstanceOf(CloudFrontPhotoUrlResolver.class);
    }

    @Test
    void local이_아니면_엔드포인트가_있어도_CloudFront를_쓴다() {
        assertThat(resolver("prod", DEFAULT_CDN, "bucket", ENDPOINT))
                .isInstanceOf(CloudFrontPhotoUrlResolver.class);
    }

    @Test
    void 에뮬레이터를_쓰는데_버킷이_비어_있으면_기동하지_않는다() {
        assertThatThrownBy(() -> resolver("local", DEFAULT_CDN, "", ENDPOINT))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("S3_BUCKET");
    }

    private PhotoUrlResolver resolver(
            String profile, String baseUrl, String bucket, String endpoint) {
        MockEnvironment environment =
                new MockEnvironment().withProperty("storage.s3.bucket", bucket);
        environment.setActiveProfiles(profile);
        GalleryCdnProperties properties =
                new GalleryCdnProperties(baseUrl, "KEY_PAIR_ID", null, Duration.ofHours(1), true);
        return GalleryCdnConfig.resolver(properties, environment, storage, uploads, endpoint);
    }
}
