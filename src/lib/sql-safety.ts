const READ_ONLY_PREFIX = /^\s*select\b/i;

const FORBIDDEN_KEYWORDS = [
  "insert",
  "update",
  "delete",
  "drop",
  "alter",
  "truncate",
  "create",
  "replace",
  "merge",
  "call",
  "copy",
  "export",
  "import",
  "grant",
  "revoke",
  "vacuum",
  "analyze",
  "reindex",
  "cluster",
  "comment",
  "lock",
  "unlock",
  "prepare",
  "execute",
  "deallocate",
];

const FORBIDDEN_PATTERNS = [
  /;\s*(insert|update|delete|drop|alter|truncate|create|replace|merge|call|copy)/i,
  /--.*(insert|update|delete|drop|alter|truncate|create|replace|merge|call|copy)/i,
  /\/\*.*(insert|update|delete|drop|alter|truncate|create|replace|merge|call|copy).*\*\//i,
];

export function isReadOnlySql(sql: string): boolean {
  const trimmed = sql.trim();

  if (!READ_ONLY_PREFIX.test(trimmed)) {
    return false;
  }

  const upper = trimmed.toUpperCase();

  for (const keyword of FORBIDDEN_KEYWORDS) {
    // Match keyword as a whole word, not part of another word
    const regex = new RegExp(`\\b${keyword}\\b`, "i");
    if (regex.test(upper)) {
      return false;
    }
  }

  for (const pattern of FORBIDDEN_PATTERNS) {
    if (pattern.test(trimmed)) {
      return false;
    }
  }

  return true;
}

export function extractSqlFromText(text: string): string | null {
  // Try to find SQL inside markdown code blocks
  const codeBlockMatch = text.match(/```(?:sql)?\s*\n([\s\S]*?)\n```/i);
  if (codeBlockMatch?.[1]) {
    return codeBlockMatch[1].trim();
  }

  // Try to find a SELECT statement
  const selectMatch = text.match(/select\b[\s\S]*?;/i);
  if (selectMatch?.[0]) {
    return selectMatch[0].trim();
  }

  // Last resort: return trimmed text if it starts with SELECT
  const trimmed = text.trim();
  if (/^select\b/i.test(trimmed)) {
    return trimmed;
  }

  return null;
}
