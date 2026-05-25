import express from "express";
import http from "http";
import cors from "cors";
import bodyParser from "body-parser";
import { config, validateProductionConfig } from "./config.js";
import { connectDB } from "./db.js";
import {
  runCode,
  mapErrorToResponse,
  isSupportedLanguage,
  normalizeStdin,
  MAX_STDIN_CHARS,
} from "./codeRunner.js";
import { resolveExecutionMode, getExecutionMode } from "./pythonRunner.js";
import { saveSnippet, getSnippetsByUser } from "./snippets.js";
import { requireAuth } from "./middleware/auth.js";
import authRoutes from "./routes/authRoutes.js";
import { setupSocket } from "./socket.js";
import { getDockerConfig } from "./dockerRunner.js";

validateProductionConfig();

const app = express();
const server = http.createServer(app);

const corsOptions = {
  origin(origin, callback) {
    if (!origin || config.frontendUrls.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error(`CORS blocked for origin: ${origin}`));
    }
  },
  credentials: true,
};

app.use(cors(corsOptions));
app.use(bodyParser.json({ limit: "1mb" }));

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    message: "online-code-editor backend is running",
    environment: config.nodeEnv,
    executionMode: getExecutionMode(),
  });
});

app.use("/auth", authRoutes);

app.post("/run", async (req, res) => {
  const { code, language: rawLanguage, stdin: rawStdin } = req.body;
  const language =
    typeof rawLanguage === "string" ? rawLanguage.trim().toLowerCase() : "python";
  const stdin = normalizeStdin(rawStdin);

  if (code == null || typeof code !== "string") {
    return res.status(400).json({
      error: 'Request body must include a string "code" field',
      errorType: "validation",
    });
  }

  if (!isSupportedLanguage(language)) {
    return res.status(400).json({
      error: 'Unsupported language. Use "python" or "java".',
      errorType: "validation",
    });
  }

  if (stdin.length > MAX_STDIN_CHARS) {
    return res.status(400).json({
      error: `Input exceeds maximum length (${MAX_STDIN_CHARS} characters)`,
      errorType: "validation",
    });
  }

  console.log(`POST /run — executing ${language} code`);

  try {
    const output = await runCode(code, language, stdin);
    console.log("POST /run — execution finished");
    res.json({ output });
  } catch (err) {
    const { status, body } = mapErrorToResponse(err);
    console.error(`POST /run — ${body.errorType}:`, body.error);
    res.status(status).json(body);
  }
});

app.post("/save", requireAuth, async (req, res) => {
  const { code } = req.body;

  if (code == null || typeof code !== "string") {
    return res.status(400).json({
      error: 'Request body must include a string "code" field',
    });
  }

  try {
    const snippet = await saveSnippet(req.user.id, code);
    console.log("POST /save — snippet saved:", snippet.id);
    res.status(201).json(snippet);
  } catch (err) {
    console.error("POST /save — failed:", err.message);
    res.status(500).json({ error: "Failed to save snippet" });
  }
});

app.get("/snippets", requireAuth, async (req, res) => {
  try {
    const snippets = await getSnippetsByUser(req.user.id);
    res.json({ snippets });
  } catch (err) {
    console.error("GET /snippets — failed:", err.message);
    res.status(500).json({ error: "Failed to fetch snippets" });
  }
});

async function start() {
  try {
    const database = await connectDB();
    await database.collection("users").createIndex({ email: 1 }, { unique: true });
  } catch (err) {
    console.error("MongoDB connection failed:", err.message);
    process.exit(1);
  }

  setupSocket(server, config.frontendUrls);

  const mode = await resolveExecutionMode();
  console.log(`Code execution mode: ${mode}`);

  if (mode === "docker") {
    const pythonDocker = getDockerConfig("python");
    const javaDocker = getDockerConfig("java");
    console.log(
      `  Docker Python: ${pythonDocker.image} | Java: ${javaDocker.image}`,
    );
    console.log(
      `  Limits: Memory ${pythonDocker.memory} | CPUs ${pythonDocker.cpus}`,
    );
  } else {
    console.log(
      "  Using local Python & Java (set CODE_EXECUTION_MODE=docker for containers)",
    );
  }

  server.listen(config.port, config.host, () => {
    console.log(`Server running on http://${config.host}:${config.port}`);
    console.log(`CORS allowed origins: ${config.frontendUrls.join(", ")}`);
  });
}

start();
