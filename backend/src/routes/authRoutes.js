import { Router } from "express";
import { signToken } from "../auth.js";
import { createUser, verifyUser, findUserById } from "../users.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

function validateCredentials(body, res) {
  const { email, password } = body;

  if (!email || typeof email !== "string" || !email.trim()) {
    res.status(400).json({ error: "Email is required" });
    return null;
  }

  if (!password || typeof password !== "string" || password.length < 6) {
    res.status(400).json({ error: "Password must be at least 6 characters" });
    return null;
  }

  return { email: email.trim(), password };
}

router.post("/signup", async (req, res) => {
  const credentials = validateCredentials(req.body, res);
  if (!credentials) return;

  try {
    const user = await createUser(credentials.email, credentials.password);
    const token = signToken(user);
    res.status(201).json({ token, user });
  } catch (err) {
    if (err.code === "EMAIL_EXISTS") {
      return res.status(409).json({ error: err.message });
    }
    console.error("POST /signup — failed:", err.message);
    res.status(500).json({ error: "Failed to create account" });
  }
});

router.post("/login", async (req, res) => {
  const credentials = validateCredentials(req.body, res);
  if (!credentials) return;

  try {
    const user = await verifyUser(credentials.email, credentials.password);

    if (!user) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const token = signToken(user);
    res.json({ token, user });
  } catch (err) {
    console.error("POST /login — failed:", err.message);
    res.status(500).json({ error: "Failed to login" });
  }
});

router.get("/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

export default router;
