# Isolated Python runtime for code execution
FROM python:3.12-alpine

RUN addgroup -g 1000 runner && \
    adduser -D -u 1000 -G runner runner

WORKDIR /code

USER runner

# Default command; backend overrides with: python code.py
ENTRYPOINT ["python"]
