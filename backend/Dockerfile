# 운영 이미지. 배포 워크플로가 linux/arm64로 빌드한다. (DEPLOYMENT.md 1절)
FROM eclipse-temurin:21-jdk@sha256:a23dfdaf46f0fed2a5332565fe504fc02cfe0149ca68f6a58722ab96020cf68d AS build
WORKDIR /src
COPY . .
# 테스트는 CI가 이미 돌렸다.
RUN ./gradlew bootJar --no-daemon -x test

FROM eclipse-temurin:21-jre@sha256:29a28010cbba870b62ada5c495c258393aef8476c9ba886059de4901024bbd6b
RUN groupadd -r app && useradd -r -g app app
COPY --from=build /src/build/libs/*.jar /app/app.jar
USER app
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD curl -fs -o /dev/null http://127.0.0.1:8080/actuator/health || exit 1
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
