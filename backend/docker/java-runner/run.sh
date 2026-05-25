#!/bin/sh
set -eu

WORK="/tmp/jrun"
mkdir -p "$WORK"

JAVA_FILE=$(ls /code/*.java 2>/dev/null | head -n 1)
if [ -z "$JAVA_FILE" ]; then
  echo "No Java source file found in /code" >&2
  exit 1
fi

cp "$JAVA_FILE" "$WORK/"
cd "$WORK"
FILE=$(basename "$JAVA_FILE")

javac "$FILE" 2>&1
STATUS=$?
if [ "$STATUS" -ne 0 ]; then
  exit "$STATUS"
fi

CLASS=$(sed -n 's/.*public class \([A-Za-z_][A-Za-z0-9_]*\).*/\1/p' "$FILE" | head -n 1)
if [ -z "$CLASS" ]; then
  CLASS="Main"
fi

if [ -f /code/stdin.txt ]; then
  exec java "$CLASS" < /code/stdin.txt 2>&1
fi

exec java "$CLASS" 2>&1
