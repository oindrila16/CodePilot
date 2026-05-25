export function extractJavaClassName(code) {
  const match = code.match(/public\s+(?:final\s+)?class\s+(\w+)/);
  return match?.[1] ?? "Main";
}
