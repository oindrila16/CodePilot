import { spawn } from "child_process";

const PYTHON_CMD = process.env.PYTHON_CMD || "python";
const JAVAC_CMD = process.env.JAVAC_CMD || "javac";
const JAVA_CMD = process.env.JAVA_CMD || "java";

function runProcess(command, args, cwd, timeoutMs, appendChunk, stdin) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let settled = false;

    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn(value);
    };

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, timeoutMs);

    if (stdin != null && stdin.length > 0) {
      child.stdin.write(stdin);
    }
    child.stdin.end();

    child.stdout.on("data", (chunk) => {
      try {
        stdout = appendChunk(stdout, chunk);
      } catch (err) {
        child.kill();
        finish(reject, err);
      }
    });

    child.stderr.on("data", (chunk) => {
      try {
        stderr = appendChunk(stderr, chunk);
      } catch (err) {
        child.kill();
        finish(reject, err);
      }
    });

    child.on("error", (err) => {
      finish(reject, err);
    });

    child.on("close", (exitCode) => {
      if (settled) return;

      finish(resolve, {
        stdout,
        stderr,
        exitCode: exitCode ?? 1,
        timedOut,
      });
    });
  });
}

export function runPythonLocally(tempDir, timeoutMs, appendChunk, stdin) {
  return runProcess(PYTHON_CMD, ["code.py"], tempDir, timeoutMs, appendChunk, stdin);
}

export function runJavaLocally(tempDir, className, timeoutMs, appendChunk, stdin) {
  const isWindows = process.platform === "win32";
  const command = isWindows ? "cmd.exe" : "/bin/sh";
  const fileName = `${className}.java`;
  const args = isWindows
    ? ["/c", `${JAVAC_CMD} ${fileName} && ${JAVA_CMD} ${className}`]
    : ["-c", `${JAVAC_CMD} ${fileName} && ${JAVA_CMD} ${className}`];

  return runProcess(command, args, tempDir, timeoutMs, appendChunk, stdin);
}
