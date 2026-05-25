# Isolated Java runtime for code execution
FROM eclipse-temurin:21-jdk-alpine

RUN addgroup -g 1000 runner && \
    adduser -D -u 1000 -G runner runner

COPY run.sh /run.sh
RUN chmod +x /run.sh

USER runner

ENTRYPOINT ["/run.sh"]
