export const ETHIOPIA_COUNTRY_CODE = "+251";
export const ETHIOPIA_PHONE_DIGITS = 9;

// Letters only (capital or small), with single spaces between words.
const FULL_NAME_PATTERN = /^[A-Za-z]+(?: [A-Za-z]+)*$/;
// Standard email format such as name@example.com.
const EMAIL_PATTERN = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
// Ethiopian phone format: +251 followed by exactly 9 digits.
const PHONE_PATTERN = /^\+251\d{9}$/;

export function hasNonLetterNameChars(value: string): boolean {
  return /[^A-Za-z\s]/.test(value);
}

export function sanitizeFullNameInput(raw: string): string {
  return raw.replace(/[^A-Za-z\s]/g, "").replace(/\s{2,}/g, " ");
}

export function validateFullName(raw: string): string | null {
  const clean = raw.trim();
  if (!clean) return "Enter the person's full name.";
  if (!FULL_NAME_PATTERN.test(clean)) {
    return "Full name must contain only letters (A–Z, a–z) and spaces.";
  }
  return null;
}

/**
 * Extracts up to 9 local digits after +251 from raw input or pasted values
 * such as "+251911223344", "251911223344", or "0911223344".
 */
export function extractEthiopianPhoneDigits(raw: string): string {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("251") && digits.length > ETHIOPIA_PHONE_DIGITS) {
    digits = digits.slice(3);
  } else if (digits.startsWith("0") && digits.length > ETHIOPIA_PHONE_DIGITS) {
    digits = digits.slice(1);
  }
  return digits.slice(0, ETHIOPIA_PHONE_DIGITS);
}

export function formatEthiopianPhone(raw: string): string {
  const digits = extractEthiopianPhoneDigits(raw);
  return digits ? `${ETHIOPIA_COUNTRY_CODE}${digits}` : "";
}

export function validateEthiopianPhone(raw: string, required = true): string | null {
  const clean = raw.trim();
  if (!clean) {
    return required ? "Enter a phone number (+251 followed by 9 digits)." : null;
  }
  if (!PHONE_PATTERN.test(clean)) {
    return "Phone number must start with +251 followed by exactly 9 digits.";
  }
  return null;
}

export function validateEmailAddress(
  raw: string,
  existingEmails: string[] = [],
  required = true,
  currentEmail?: string
): string | null {
  const clean = raw.trim().toLowerCase();
  if (!clean) {
    return required ? "Enter an email address (e.g. name@example.com)." : null;
  }
  if (!EMAIL_PATTERN.test(clean)) {
    return "Enter a valid email address (e.g. name@example.com).";
  }
  const current = currentEmail?.trim().toLowerCase();
  if (clean !== current && existingEmails.some((e) => e.trim().toLowerCase() === clean)) {
    return "This email address is already in use.";
  }
  return null;
}

export function validateUniqueUsername(
  raw: string,
  existingUsernames: string[]
): string | null {
  const clean = raw.trim();
  if (!clean) return "Enter a unique username.";
  if (/\s/.test(clean)) return "Username cannot contain spaces.";
  if (existingUsernames.some((u) => u.trim().toLowerCase() === clean.toLowerCase())) {
    return "This username is already taken.";
  }
  return null;
}

export interface PasswordRuleResult {
  id: "length" | "upper" | "lower" | "number" | "special";
  label: string;
  suggestion: string;
  passed: boolean;
}

export interface PasswordStrengthResult {
  level: "empty" | "weak" | "medium" | "strong";
  score: number; // 0..5
  label: string;
  rules: PasswordRuleResult[];
  suggestions: string[];
  isStrong: boolean;
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const rules: PasswordRuleResult[] = [
    {
      id: "length",
      label: "At least 8 characters",
      suggestion: "Use at least 8 characters",
      passed: password.length >= 8,
    },
    {
      id: "upper",
      label: "Uppercase letter (A–Z)",
      suggestion: "Add an uppercase letter (A–Z)",
      passed: /[A-Z]/.test(password),
    },
    {
      id: "lower",
      label: "Lowercase letter (a–z)",
      suggestion: "Add a lowercase letter (a–z)",
      passed: /[a-z]/.test(password),
    },
    {
      id: "number",
      label: "Number (0–9)",
      suggestion: "Add a number (0–9)",
      passed: /\d/.test(password),
    },
    {
      id: "special",
      label: "Special character (!@#$%...)",
      suggestion: "Add a special character (e.g. !@#$%&*)",
      passed: /[^A-Za-z0-9\s]/.test(password),
    },
  ];

  const score = rules.filter((r) => r.passed).length;
  const suggestions = rules.filter((r) => !r.passed).map((r) => r.suggestion);

  if (!password) {
    return {
      level: "empty",
      score: 0,
      label: "",
      rules,
      suggestions,
      isStrong: false,
    };
  }

  const isStrong = score === 5;
  const level: PasswordStrengthResult["level"] = isStrong
    ? "strong"
    : password.length >= 8 && score >= 3
      ? "medium"
      : "weak";
  const label = level === "strong" ? "Strong" : level === "medium" ? "Weak — needs improvement" : "Weak";

  return { level, score, label, rules, suggestions, isStrong };
}

export function validateStrongPassword(password: string): string | null {
  if (!password) return "Enter a password.";
  const result = evaluatePasswordStrength(password);
  if (result.isStrong) return null;
  return `Password is weak. ${result.suggestions.join(", ")}.`;
}

export function generateStrongPassword(length = 12): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const specials = "!@#$%&*?";
  const all = upper + lower + digits + specials;

  const pick = (pool: string) => {
    const buf = new Uint32Array(1);
    if (typeof crypto !== "undefined" && crypto.getRandomValues) {
      crypto.getRandomValues(buf);
      return pool[buf[0] % pool.length];
    }
    return pool[Math.floor(Math.random() * pool.length)];
  };

  const chars = [pick(upper), pick(lower), pick(digits), pick(specials)];
  while (chars.length < Math.max(8, length)) {
    chars.push(pick(all));
  }
  // Fisher-Yates shuffle
  for (let i = chars.length - 1; i > 0; i--) {
    const buf = new Uint32Array(1);
    const j =
      typeof crypto !== "undefined" && crypto.getRandomValues
        ? (crypto.getRandomValues(buf), buf[0] % (i + 1))
        : Math.floor(Math.random() * (i + 1));
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}
