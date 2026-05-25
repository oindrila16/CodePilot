import { spawn } from "child_process";
import { randomBytes } from "crypto";
import { config } from "./config.js";

export function getDockerConfig(language = "python") {
  const image =
    language === "java" ? config.docker.javaImage : config.docker.pythonImage;
  return {
    image,
    memory: config.docker.memory,
    cpus: config.docker.cpus,
    pidsLimit: config.docker.pidsLimit,
  };
}

function toDockerVolumePath(dirPath) {
  // Docker Desktop on Windows accepts absolute paths with forward slashes
  return dirPath.replace(/\\/g, "/");
}

function runDockerCommand(args, timeoutMs) {
  return new Promise((resolve, reject) => {
    const child = spawn("docker", args, { windowsHide: true });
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

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });

    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });

    child.on("error", (err) => {
      finish(reject, err);
    });

    child.on("close", (exitCode) => {
      finish(resolve, {
        stdout,
        stderr,
        exitCode: exitCode ?? 1,
        timedOut,
      });
    });
  });
}

function killContainer(containerName) {
  return new Promise((resolve) => {
    const killer = spawn("docker", ["kill", containerName], {
      windowsHide: true,
    });
    killer.on("close", () => resolve());
    killer.on("error", () => resolve());
  });
}

function buildSandboxRunArgs(containerName, volumePath) {
  return [
    "run",
    "--rm",
    "--name",
    containerName,
    "--network",
    "none",
    "--memory",
    config.docker.memory,
    "--memory-swap",
    config.docker.memory,
    "--cpus",
    config.docker.cpus,
    "--pids-limit",
    config.docker.pidsLimit,
    "--security-opt",
    "no-new-privileges",
    "--read-only",
    "--tmpfs",
    "/tmp:rw,noexec,nosuid,size=16m",
    "-v",
    `${volumePath}:/code:ro`,
    "-w",
    "/code",
  ];
}

export async function runPythonInDocker(
  tempDir,
  timeoutMs,
  appendChunk,
  hasStdin = false,
) {
  const containerName = `code-exec-${randomBytes(8).toString("hex")}`;
  const volumePath = toDockerVolumePath(tempDir);

  const runArgs = buildSandboxRunArgs(containerName, volumePath);

  if (hasStdin) {
    runArgs.push(
      "--entrypoint",
      "sh",
      config.docker.pythonImage,
      "-c",
      "python code.py < /code/stdin.txt",
    );
  } else {
    runArgs.push(config.docker.pythonImage, "code.py");
  }

  return new Promise((resolve, reject) => {
    const child = spawn("docker", runArgs, { windowsHide: true });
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

    const timer = setTimeout(async () => {
      timedOut = true;
      child.kill();
      await killContainer(containerName);
    }, timeoutMs);

    child.stdout.on("data", (chunk) => {
      try {
        stdout = appendChunk(stdout, chunk);
      } catch (err) {
        child.kill();
        killContainer(containerName);
        finish(reject, err);
      }
    });

    child.stderr.on("data", (chunk) => {
      try {
        stderr = appendChunk(stderr, chunk);
      } catch (err) {
        child.kill();
        killContainer(containerName);
        finish(reject, err);
      }
    });

    child.on("error", (err) => {
      finish(reject, err);
    });

    child.on("close", (exitCode) => {
      if (settled) return;

      if (timedOut) {
        finish(reject, {
          timedOut: true,
          stdout,
          stderr,
          exitCode: exitCode ?? 124,
        });
        return;
      }

      finish(resolve, {
        stdout,
        stderr,
        exitCode: exitCode ?? 1,
        timedOut: false,
      });
    });
  });
}

export async function runJavaInDocker(
  tempDir,
  timeoutMs,
  appendChunk,
  _hasStdin = false,
) {
  const containerName = `code-exec-${randomBytes(8).toString("hex")}`;
  const volumePath = toDockerVolumePath(tempDir);

  const runArgs = [
    "run",
    "--rm",
    "--name",
    containerName,
    "--network",
    "none",
    "--memory",
    config.docker.memory,
    "--memory-swap",
    config.docker.memory,
    "--cpus",
    config.docker.cpus,
    "--pids-limit",
    config.docker.pidsLimit,
    "--security-opt",
    "no-new-privileges",
    "--read-only",
    "--tmpfs",
    "/tmp:rw,noexec,nosuid,size=32m",
    "-v",
    `${volumePath}:/code:ro`,
    config.docker.javaImage,
  ];

  return new Promise((resolve, reject) => {
    const child = spawn("docker", runArgs, { windowsHide: true });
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

    const timer = setTimeout(async () => {
      timedOut = true;
      child.kill();
      await killContainer(containerName);
    }, timeoutMs);

    child.stdout.on("data", (chunk) => {
      try {
        stdout = appendChunk(stdout, chunk);
      } catch (err) {
        child.kill();
        killContainer(containerName);
        finish(reject, err);
      }
    });

    child.stderr.on("data", (chunk) => {
      try {
        stderr = appendChunk(stderr, chunk);
      } catch (err) {
        child.kill();
        killContainer(containerName);
        finish(reject, err);
      }
    });

    child.on("error", (err) => {
      finish(reject, err);
    });

    child.on("close", (exitCode) => {
      if (settled) return;

      if (timedOut) {
        finish(reject, {
          timedOut: true,
          stdout,
          stderr,
          exitCode: exitCode ?? 124,
        });
        return;
      }

      finish(resolve, {
        stdout,
        stderr,
        exitCode: exitCode ?? 1,
        timedOut: false,
      });
    });
  });
}

export async function checkDockerAvailable() {
  try {
    const result = await runDockerCommand(["info", "--format", "{{.ServerVersion}}"], 10000);
    return result.exitCode === 0;
  } catch {
    return false;
  }
}
