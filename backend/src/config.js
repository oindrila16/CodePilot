import "dotenv/config";

const isProduction = process.env.NODE_ENV === "production";

function requireEnv(name, fallback = null) {
  const value = process.env[name] ?? fallback;
  if (isProduction && !value && fallback === null) {
    console.warn(`Warning: ${name} is not set in production`);
  }
  return value;
}

export const config = {
  nodeEnv: process.env.NODE_ENV || "development",
  isProduction,
  port: Number(process.env.PORT) || 5000,
  host: process.env.HOST || "0.0.0.0",

  mongodbUri: process.env.MONGODB_URI || "mongodb://127.0.0.1:27017",
  mongodbDb: process.env.MONGODB_DB || "online-code-editor",

  jwtSecret: process.env.JWT_SECRET || "dev-secret-change-in-production",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",

  frontendUrls: (process.env.FRONTEND_URL || "http://localhost:5173")
    .split(",")
    .map((url) => url.trim())
    .filter(Boolean),

  codeExecutionMode: process.env.CODE_EXECUTION_MODE || "auto",

  docker: {
    pythonImage:
      process.env.DOCKER_PYTHON_IMAGE || "online-code-editor-python:latest",
    javaImage:
      process.env.DOCKER_JAVA_IMAGE || "online-code-editor-java:latest",
    memory: process.env.DOCKER_MEMORY_LIMIT || "128m",
    cpus: process.env.DOCKER_CPU_LIMIT || "0.5",
    pidsLimit: process.env.DOCKER_PIDS_LIMIT || "50",
  },
};

export function validateProductionConfig() {
  if (!config.isProduction) return;

  if (config.jwtSecret === "dev-secret-change-in-production") {
    console.error("FATAL: Set JWT_SECRET in production");
    process.exit(1);
  }

  if (!process.env.MONGODB_URI) {
    console.error("FATAL: Set MONGODB_URI in production (e.g. MongoDB Atlas)");
    process.exit(1);
  }
}
