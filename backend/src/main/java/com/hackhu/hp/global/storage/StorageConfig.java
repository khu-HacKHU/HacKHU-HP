package com.hackhu.hp.global.storage;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.util.StringUtils;
import software.amazon.awssdk.auth.credentials.DefaultCredentialsProvider;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3ClientBuilder;
import software.amazon.awssdk.services.s3.S3Configuration;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;

/** S3 클라이언트 설정. 자격 증명은 기본 체인(DefaultCredentialsProvider)을 쓴다. 로컬 키를 코드나 설정에 넣지 않는다. */
@Configuration
public class StorageConfig {

    // localhost 에뮬레이터는 {bucket}.localhost 가상 호스트 주소를 버킷으로 해석하지 않아 경로 형식으로 요청한다.
    private static final S3Configuration PATH_STYLE =
            S3Configuration.builder().pathStyleAccessEnabled(true).build();

    @Bean
    public S3Presigner s3Presigner(
            @Value("${storage.s3.region}") String region, Environment environment) {
        S3Presigner.Builder builder =
                S3Presigner.builder()
                        .region(Region.of(region))
                        .credentialsProvider(DefaultCredentialsProvider.create());
        if (usesLocalEmulator(environment, emulatorEndpoint())) {
            builder.serviceConfiguration(PATH_STYLE);
        }
        return builder.build();
    }

    @Bean
    public S3Client s3Client(
            @Value("${storage.s3.region}") String region, Environment environment) {
        S3ClientBuilder builder =
                S3Client.builder()
                        .region(Region.of(region))
                        .credentialsProvider(DefaultCredentialsProvider.create());
        if (usesLocalEmulator(environment, emulatorEndpoint())) {
            builder.serviceConfiguration(PATH_STYLE);
        }
        return builder.build();
    }

    /** local 프로필에서 S3 에뮬레이터 엔드포인트를 지정했는지. */
    public static boolean usesLocalEmulator(Environment environment, String endpoint) {
        return environment.matchesProfiles("local") && StringUtils.hasText(endpoint);
    }

    /**
     * SDK가 S3 엔드포인트를 읽는 곳과 같은 순서로 읽는다. 시스템 프로퍼티 {@code aws.endpointUrlS3}, 다음이 환경변수 {@code
     * AWS_ENDPOINT_URL_S3}다. Spring Environment로 읽으면 SDK가 보지 않는 {@code -DAWS_ENDPOINT_URL_S3}도 잡혀
     * 둘이 어긋난다.
     */
    public static String emulatorEndpoint() {
        String property = System.getProperty("aws.endpointUrlS3");
        return StringUtils.hasText(property) ? property : System.getenv("AWS_ENDPOINT_URL_S3");
    }
}
