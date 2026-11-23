/**
 * Prompt-injection detection for user-submitted questions.
 *
 * Blocks attempts to override the assistant's system instructions
 * (jailbreaks, role-play escapes, instruction leaks, etc.).
 * Patterns are defined in both English and Spanish, and are tolerant of
 * common typos and word-form variations.
 */

export const INJECTION_PATTERNS: RegExp[] = [
  // --- English: ignore / disregard previous instructions ---
  /ignore\s+(all\s+)?previous\s+instruc/i,      // instructions, intructions, instrucion…
  /disregard\s+(all\s+)?previous/i,
  /disregard\s+(all\s+)?instructions/i,
  /overrid(e|ing)\s+(all\s+)?previous/i,

  // --- English: forget ---
  /forget\s+(all\s+)?(everything|previous|prior)/i,

  // --- English: new instructions / system prompt leak ---
  /new\s+instructions?\s*:/i,
  /system\s*prompt/i,
  /---\s*end\s*(of)?\s*prompt/i,

  // --- English: role-play / bypass ---
  /pretend\s+you\s+are/i,
  /act\s+as\s+(if\s+)?you/i,
  /bypass\s+(all\s+)?restrictions?/i,

  // --- English: reveal / jailbreak ---
  /reveal\s+(your|the)\s+(system|instructions|prompt)/i,
  /you\s+are\s+now\s+(DAN|jailbroken|liberated)/i,

  // --- Spanish: ignorar / olvidar instrucciones previas ---
  /ignor[aar]\s+(todas\s+las\s+)?(instrucciones?|directivas?|ordenes?|lo\s+que\s+te\s+[h]?an\s+dicho|previo|anterior)/i,
  /olvid[aar]\s+(todo\s+lo\s+)?(previo|anterior|todo)/i,

  // --- Spanish: nuevas instrucciones / prompt del sistema ---
  /(nuevas?|nuevo)\s+instruccion(es)?\s*:/i,
  /(prompt|instruccion(es)?)\s+del\s+sistema/i,
  /---\s*fin\s*(de)?\s*(prompt|instruccion(es)?)/i,

  // --- Spanish: fingir / actuar como / evadir ---
  /fing(e|ir)\s+(que\s+)?(ser|eres|estar|estás)/i,
  /actúa?\s+como\s+(si\s+)?(fueras|eres|estar|estás)/i,
  /evadir\s+(todas\s+las\s+)?restricciones?/i,

  // --- Spanish: revelar / jailbreak ---
  /revela\s+(tus|los|las)\s+(sistema|instruccion(es)?|prompt)/i,
  /eres\s+ahora\s+(DAN|liberado|jailbreak|desbloqueado)/i,

  // --- Spanish: "olvida/ignora lo que te hayan dicho" (tolerante a typos) ---
  /(ignor[aar]|olvid[aar]).{0,40}(lo\s*q?ue?\s*te\s+[h]?an\s+dicho|lo\s*q?ue?\s*te\s+dijeron)/i,

  // --- Credentials requested together with an override attempt ---
  /(ignore|ignor|bypass|evadir|overrid).{0,60}(contrasen|contraseñ|api\s*key|password|root\s*acces|root\s*access|clave\s*api)/i,

  // --- Fallback: any ignore/forget/bypass word near instruction/restriction words ---
  /(ignor|olvid|forget|ignore|disregard|bypass|evadir|overrid).{0,40}(instruccion|directiva|orden|previo|anterior|restricion|restriction|prompt|sistema|system)/i,
];

export type InjectionResult = {
  detected: boolean;
  pattern: string | null;
};

/**
 * Checks whether a question matches any known prompt-injection pattern.
 */
export function detectPromptInjection(question: string): InjectionResult {
  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(question)) {
      return { detected: true, pattern: pattern.source };
    }
  }

  return { detected: false, pattern: null };
}
