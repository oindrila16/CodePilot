import { runPythonCode, mapErrorToResponse } from "./pythonRunner.js";
import { runJavaCode } from "./javaRunner.js";

export const SUPPORTED_LANGUAGES = ["python", "java"];
export const MAX_STDIN_CHARS = 64 * 1024;

export function isSupportedLanguage(language) {
  return SUPPORTED_LANGUAGES.includes(language);
}

export function normalizeStdin(stdin) {
  if (stdin == null) return "";
  if (typeof stdin !== "string") return "";
  return stdin;
}

export async function runCode(code, language = "python", stdin = "") {
  const normalizedStdin = normalizeStdin(stdin);

  if (language === "java") {
    return runJavaCode(code, normalizedStdin);
  }
  return runPythonCode(code, normalizedStdin);
}

export { mapErrorToResponse };
