package com.hackhu.hp.domain.gallery.config;

import com.hackhu.hp.domain.gallery.service.CloudFrontPhotoUrlResolver;
import com.hackhu.hp.domain.gallery.service.PhotoUrlResolver;
import com.hackhu.hp.global.storage.PresignedUrlService;
import com.hackhu.hp.global.storage.StorageConfig;
import com.hackhu.hp.global.storage.UploadRecord;
import com.hackhu.hp.global.storage.UploadRecordRepository;
import java.security.KeyPairGenerator;
import java.security.NoSuchAlgorithmException;
import java.security.PrivateKey;
import java.time.Clock;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.util.StringUtils;

@Slf4j
@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(GalleryCdnProperties.class)
class GalleryCdnConfig {

    @Bean
    PhotoUrlResolver photoUrlResolver(
            GalleryCdnProperties properties,
            Environment environment,
            PresignedUrlService storage,
            UploadRecordRepository uploads) {
        return resolver(
                properties, environment, storage, uploads, StorageConfig.emulatorEndpoint());
    }

    /**
     * 엔드포인트는 SDK와 같은 소스(StorageConfig.emulatorEndpoint)에서 읽은 값을 받는다. 테스트가 환경변수 없이 분기를 고를 수 있게 따로
     * 뺐다.
     */
    static PhotoUrlResolver resolver(
            GalleryCdnProperties properties,
            Environment environment,
            PresignedUrlService storage,
            UploadRecordRepository uploads,
            String emulatorEndpoint) {
        // 로컬 S3 에뮬레이터를 명시한 경우에만 임시 CDN 대신 객체를 직접 서명한다.
        if (StorageConfig.usesLocalEmulator(environment, emulatorEndpoint)
                && "https://cdn.local.invalid".equals(properties.baseUrl())) {
            if (!StringUtils.hasText(environment.getProperty("storage.s3.bucket"))) {
                throw new IllegalStateException("AWS_ENDPOINT_URL_S3를 쓰려면 S3_BUCKET도 설정해야 합니다.");
            }
            // shortcut: 사진마다 업로드 기록을 한 번씩 조회한다. local 전용이라 두고, 운영 경로에 쓰게 되면 Photo에 형식을 저장한다.
            return key ->
                    storage.presignPhoto(
                                    key,
                                    uploads.findByObjectKey(key)
                                            .map(UploadRecord::getContentType)
                                            .orElse(null),
                                    properties.urlTtl())
                            .toExternalForm();
        }
        // 설정이 빠졌으면 서버를 띄우지 않는다. 깨진 사진 주소를 내려주는 것보다 배포 단계에서 바로 드러나는 편이 낫다.
        if (!StringUtils.hasText(properties.baseUrl())
                || !StringUtils.hasText(properties.keyPairId())) {
            throw new IllegalStateException(
                    "gallery.cdn.base-url과 gallery.cdn.key-pair-id를 설정해야 합니다.");
        }
        if (!properties.baseUrl().startsWith("https://")) {
            throw new IllegalStateException("gallery.cdn.base-url은 https 주소여야 합니다.");
        }
        return new CloudFrontPhotoUrlResolver(
                properties.baseUrl(),
                properties.keyPairId(),
                privateKey(properties),
                properties.urlTtl(),
                Clock.systemUTC());
    }

    private static PrivateKey privateKey(GalleryCdnProperties properties) {
        if (StringUtils.hasText(properties.privateKey())) {
            return PemPrivateKeys.parseRsa(properties.privateKey());
        }
        if (!properties.allowEphemeralKey()) {
            throw new IllegalStateException("gallery.cdn.private-key를 설정해야 합니다.");
        }
        // local과 테스트에서만 쓴다. 이 키로 만든 URL은 실제 CloudFront에서 열리지 않는다.
        log.warn("gallery.cdn.private-key가 없어 임시 키로 서명합니다. 사진 주소는 실제로 열리지 않습니다.");
        try {
            KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
            generator.initialize(2048);
            return generator.generateKeyPair().getPrivate();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("임시 RSA 키를 만들 수 없습니다.", e);
        }
    }
}
