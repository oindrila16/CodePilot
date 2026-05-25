import fs from "fs/promises";
import path from "path";
import os from "os";
import { config } from "./config.js";
import { runJavaInDocker } from "./dockerRunner.js";
import { runJavaLocally } from "./localRunner.js";
import { extractJavaClassName } from "./javaUtils.js";
import {
  ExecutionError,
  ErrorType,
  resolveExecutionMode,
  withExecutionLock,
} from "./pythonRunner.js";

const TIMEOUT_MS = 5000;
const MAX_OUTPUT_CHARS = 64 * 1024;
const TEMP_PREFIX = "online-code-editor-";

function normalizeNewlines(text) {
  return text.replace(/\r\n/g, "\n");
}

function truncateForLimit(text, limit = MAX_OUTPUT_CHARS) {
  if (text.length <= limit) return text;
  return `${text.slice(0, limit)}\n\n[Output truncated: exceeded ${limit} character limit]`;
}

function appendChunk(current, chunk) {
  const next = current + chunk.toString();
  if (next.length > MAX_OUTPUT_CHARS) {
    throw new ExecutionError(
      ErrorType.OUTPUT_LIMIT,
      `Output limit exceeded (maximum ${MAX_OUTPUT_CHARS} characters)`,
      `Output limit exceeded (maximum ${MAX_OUTPUT_CHARS} characters)`,
    );
  }
  return next;
}

function isCompileError(stderr, stdout) {
  const combined = `${stderr}\n${stdout}`;
  return /error:\s/m.test(combined) || /\.java:\d+:/m.test(combined);
}

function isRuntimeError(stderr, exitCode) {
  return (
    exitCode !== 0 &&
    (/Exception in thread|Caused by:|at\s+[\w$.]+\(/m.test(stderr) ||
      /(?:Exception|Error):\s/m.test(stderr))
  );
}

function isMemoryError(exitCode, stderr) {
  return (
    exitCode === 137 ||
    /OutOfMemoryError|java\.lang\.OutOfMemoryError|Cannot allocate memory|Killed/i.test(
      stderr,
    )
  );
}

function extractCompileMessage(stderr, stdout) {
  const lines = normalizeNewlines(`${stderr}\n${stdout}`)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const errorLine =
    lines.find((line) => /error:/i.test(line)) ||
    lines.find((line) => /\.java:\d+:/.test(line));

  return errorLine
    ? `Compile error: ${errorLine}`
    : "Compile error: failed to compile Java code";
}

function extractRuntimeMessage(stderr) {
  const lines = normalizeNewlines(stderr)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const errorLine = lines.find(
    (line) =>
      /(?:Exception|Error):/.test(line) && !line.startsWith("at "),
  );

  if (errorLine) {
    return `Runtime error: ${errorLine}`;
  }

  const causedBy = lines.find((line) => line.startsWith("Caused by:"));
  if (causedBy) {
    return `Runtime error: ${causedBy}`;
  }

  return "Runtime error: an error occurred while running your code";
}

function classifyJavaResult({ stdout, stderr, exitCode }) {
  const out = normalizeNewlines(stdout).trimEnd();
  const err = normalizeNewlines(stderr).trimEnd();

  if (isCompileError(err, out)) {
    const message = extractCompileMessage(err, out);
    throw new ExecutionError(
      ErrorType.SYNTAX,
      message,
      err || out || message,
    );
  }

  if (isMemoryError(exitCode, err)) {
    throw new ExecutionError(
      ErrorType.RUNTIME,
      "Runtime error: memory limit exceeded",
      err || "Process killed: exceeded memory limit",
    );
  }

  if (isRuntimeError(err, exitCode)) {
    throw new ExecutionError(
      ErrorType.RUNTIME,
      extractRuntimeMessage(err),
      err || extractRuntimeMessage(err),
    );
  }

  if (exitCode !== 0) {
    const message = err || out || `Process exited with code ${exitCode}`;
    if (/Could not find or load main class/i.test(message)) {
      throw new ExecutionError(
        ErrorType.RUNTIME,
        "Runtime error: main class not found. Use a public class named Main, or match the filename.",
        message,
      );
    }
    throw new ExecutionError(
      ErrorType.RUNTIME,
      `Runtime error: ${message}`,
      err || message,
    );
  }

  const parts = [];
  if (out) parts.push(out);
  if (err) parts.push(err);

  if (parts.length === 0) {
    return "(no output)";
  }

  return parts.join("\n");
}

async function cleanupTempDir(tempDir) {
  try {
    await fs.rm(tempDir, { recursive: true, force: true });
  } catch (err) {
    console.error("Failed to delete temp directory:", tempDir, err.message);
  }
}

async function runExecution(tempDir, className, stdin) {
  const mode = await resolveExecutionMode();

  if (mode === "docker") {
    return runJavaInDocker(tempDir, TIMEOUT_MS, appendChunk);
  }

  return runJavaLocally(tempDir, className, TIMEOUT_MS, appendChunk, stdin);
}

async function executeJavaCode(code, stdin = "") {
  const className = extractJavaClassName(code);
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), TEMP_PREFIX));
  const fileName = `${className}.java`;
  const filePath = path.join(tempDir, fileName);

  try {
    await fs.writeFile(filePath, code, "utf8");
    if (stdin.length > 0) {
      await fs.writeFile(path.join(tempDir, "stdin.txt"), stdin, "utf8");
    }

    let result;
    try {
      result = await runExecution(tempDir, className, stdin);
    } catch (err) {
      if (err?.timedOut) {
        throw new ExecutionError(
          ErrorType.TIMEOUT,
          "Timeout: execution exceeded 5 seconds",
          "Timeout: execution exceeded 5 seconds",
        );
      }
      throw err;
    }

    if (result.timedOut) {
      throw new ExecutionError(
        ErrorType.TIMEOUT,
        "Timeout: execution exceeded 5 seconds",
        "Timeout: execution exceeded 5 seconds",
      );
    }

    const combined = `${result.stdout}\n${result.stderr}`;
    if (/Unable to find image|pull access denied|repository does not exist/i.test(combined)) {
      throw new ExecutionError(
        ErrorType.DOCKER_UNAVAILABLE,
        `Docker image not found. Build it with: npm run docker:build:java (image: ${config.docker.javaImage})`,
        combined.trim(),
      );
    }

    return truncateForLimit(classifyJavaResult(result));
  } finally {
    await cleanupTempDir(tempDir);
  }
}

export async function runJavaCode(code, stdin = "") {
  return withExecutionLock(() => executeJavaCode(code, stdin));
}
