import fs from "fs/promises";
import path from "path";
import os from "os";
import { config } from "./config.js";
import { checkDockerAvailable } from "./dockerRunner.js";
import { runPythonInDocker } from "./dockerRunner.js";
import { runPythonLocally } from "./localRunner.js";

let resolvedExecutionMode = null;

const TIMEOUT_MS = 5000;
const MAX_OUTPUT_CHARS = 64 * 1024;
const TEMP_PREFIX = "online-code-editor-";

export const ErrorType = {
  TIMEOUT: "timeout",
  SYNTAX: "syntax",
  RUNTIME: "runtime",
  OUTPUT_LIMIT: "output_limit",
  BUSY: "busy",
  DOCKER_UNAVAILABLE: "docker_unavailable",
  PYTHON_NOT_FOUND: "python_not_found",
  JAVA_NOT_FOUND: "java_not_found",
  INTERNAL: "internal",
};

export async function resolveExecutionMode() {
  if (resolvedExecutionMode) return resolvedExecutionMode;

  const mode = config.codeExecutionMode;

  if (mode === "local") {
    resolvedExecutionMode = "local";
    return resolvedExecutionMode;
  }

  if (mode === "docker") {
    const dockerOk = await checkDockerAvailable();
    if (!dockerOk) {
      throw new ExecutionError(
        ErrorType.DOCKER_UNAVAILABLE,
        "Docker is required (CODE_EXECUTION_MODE=docker) but is not available",
        "Docker is not available",
      );
    }
    resolvedExecutionMode = "docker";
    return resolvedExecutionMode;
  }

  const dockerOk = await checkDockerAvailable();
  resolvedExecutionMode = dockerOk ? "docker" : "local";
  return resolvedExecutionMode;
}

export function getExecutionMode() {
  return resolvedExecutionMode ?? config.codeExecutionMode;
}

export class ExecutionError extends Error {
  constructor(type, message, output = message) {
    super(message);
    this.name = "ExecutionError";
    this.type = type;
    this.output = output;
  }
}

let executionLock = Promise.resolve();

export function withExecutionLock(fn) {
  const result = executionLock.then(() => fn());
  executionLock = result
    .catch(() => {})
    .then(() => undefined);
  return result;
}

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

function isSyntaxError(stderr) {
  return /(?:SyntaxError|IndentationError|TabError|SyntaxWarning):/m.test(stderr);
}

function isRuntimeError(stderr, exitCode) {
  return (
    exitCode !== 0 &&
    (/Traceback \(most recent call last\):/m.test(stderr) ||
      /(?:Error|Exception):/m.test(stderr))
  );
}

function isMemoryError(exitCode, stderr) {
  return (
    exitCode === 137 ||
    /MemoryError|Cannot allocate memory|Killed/i.test(stderr)
  );
}

function extractSyntaxMessage(stderr) {
  const lines = normalizeNewlines(stderr).split("\n");
  const errorLine = lines.find((line) =>
    /^(?:\s*File "[^"]+", line \d+)?\s*\S*Error:/.test(line),
  );

  if (errorLine) {
    const msg = errorLine.trim().replace(/^Syntax error:\s*/i, "");
    return `Syntax error: ${msg}`;
  }

  return "Syntax error: invalid Python code";
}

function extractRuntimeMessage(stderr) {
  const lines = normalizeNewlines(stderr)
    .split("\n")
    .map((line) => line.trimEnd())
    .filter(Boolean);

  const errorLine = [...lines]
    .reverse()
    .find((line) => /(?:Error|Exception):/.test(line));

  if (errorLine) {
    return `Runtime error: ${errorLine.trim()}`;
  }

  const lastLine = lines[lines.length - 1];
  return lastLine
    ? `Runtime error: ${lastLine}`
    : "Runtime error: an error occurred while running your code";
}

function classifyExecutionResult({ stdout, stderr, exitCode }) {
  const out = normalizeNewlines(stdout).trimEnd();
  const err = normalizeNewlines(stderr).trimEnd();

  if (isSyntaxError(err)) {
    throw new ExecutionError(
      ErrorType.SYNTAX,
      extractSyntaxMessage(err),
      err || extractSyntaxMessage(err),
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
    const message = err || `Process exited with code ${exitCode}`;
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

async function runExecution(tempDir, stdin) {
  const mode = await resolveExecutionMode();
  const hasStdin = stdin != null && stdin.length > 0;

  if (mode === "docker") {
    return runPythonInDocker(tempDir, TIMEOUT_MS, appendChunk, hasStdin);
  }

  return runPythonLocally(tempDir, TIMEOUT_MS, appendChunk, stdin);
}

async function executePythonCode(code, stdin = "") {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), TEMP_PREFIX));
  const filePath = path.join(tempDir, "code.py");

  try {
    await fs.writeFile(filePath, code, "utf8");
    if (stdin.length > 0) {
      await fs.writeFile(path.join(tempDir, "stdin.txt"), stdin, "utf8");
    }

    let result;
    try {
      result = await runExecution(tempDir, stdin);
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
        `Docker image not found. Build it with: npm run docker:build (image: ${config.docker.pythonImage})`,
        combined.trim(),
      );
    }

    return truncateForLimit(classifyExecutionResult(result));
  } finally {
    await cleanupTempDir(tempDir);
  }
}

export async function runPythonCode(code, stdin = "") {
  return withExecutionLock(() => executePythonCode(code, stdin));
}

export function mapErrorToResponse(err) {
  if (err instanceof ExecutionError) {
    const statusByType = {
      [ErrorType.TIMEOUT]: 408,
      [ErrorType.SYNTAX]: 400,
      [ErrorType.RUNTIME]: 422,
      [ErrorType.OUTPUT_LIMIT]: 413,
      [ErrorType.BUSY]: 429,
      [ErrorType.DOCKER_UNAVAILABLE]: 503,
      [ErrorType.INTERNAL]: 500,
    };

    return {
      status: statusByType[err.type] ?? 500,
      body: {
        error: err.message,
        output: err.output,
        errorType: err.type,
      },
    };
  }

  if (err?.code === "ENOENT") {
    const isDocker = getExecutionMode() === "docker";
    const message = isDocker
      ? "Docker is not installed or not available on PATH. See backend/docker/README.md"
      : "Python or Java is not installed or not available on PATH";
    return {
      status: 503,
      body: {
        error: message,
        output: message,
        errorType: isDocker
          ? ErrorType.DOCKER_UNAVAILABLE
          : ErrorType.PYTHON_NOT_FOUND,
      },
    };
  }

  if (/docker|container/i.test(err?.message ?? "")) {
    const message = err.message || "Docker execution failed";
    return {
      status: 503,
      body: {
        error: message,
        output: message,
        errorType: ErrorType.DOCKER_UNAVAILABLE,
      },
    };
  }

  const message = err?.message || "Failed to execute code";
  return {
    status: 500,
    body: {
      error: message,
      output: message,
      errorType: ErrorType.INTERNAL,
    },
  };
}
