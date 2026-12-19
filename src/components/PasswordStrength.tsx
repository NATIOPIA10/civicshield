import {
  evaluatePasswordStrength,
  generateStrongPassword,
} from "../accountValidation";
import { Icon } from "./icons";

interface PasswordStrengthProps {
  password: string;
  onSuggest?: (suggested: string) => void;
}

export function PasswordStrength({ password, onSuggest }: PasswordStrengthProps) {
  const result = evaluatePasswordStrength(password);

  const barTone =
    result.level === "strong"
      ? "bg-civic"
      : result.level === "medium"
        ? "bg-signal"
        : "bg-alert";

  const labelTone =
    result.level === "strong"
      ? "text-civic-dark"
      : result.level === "medium"
        ? "text-signal"
        : "text-alert";

  return (
    <div className="mt-2 rounded-lg border border-line bg-paper p-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-muted">Password strength:</span>
          {result.level !== "empty" ? (
            <span className={`font-bold ${labelTone}`}>{result.label}</span>
          ) : (
            <span className="text-muted">Not entered</span>
          )}
        </div>
        {onSuggest && (
          <button
            type="button"
            onClick={() => onSuggest(generateStrongPassword(12))}
            className="link text-xs font-semibold"
          >
            Suggest strong password
          </button>
        )}
      </div>

      <div
        className="mt-2 grid grid-cols-5 gap-1"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={5}
        aria-valuenow={result.score}
        aria-label="Password strength"
      >
        {[1, 2, 3, 4, 5].map((step) => (
          <span
            key={step}
            className={`h-1.5 rounded-full transition-colors ${
              result.score >= step ? barTone : "bg-line"
            }`}
          />
        ))}
      </div>

      <ul className="mt-2.5 grid gap-1">
        {result.rules.map((rule) => (
          <li
            key={rule.id}
            className={`flex items-center gap-1.5 ${
              rule.passed ? "text-civic-dark" : "text-muted"
            }`}
          >
            {rule.passed ? (
              <Icon
                name="check"
                className="h-3.5 w-3.5 shrink-0 text-civic"
              />
            ) : (
              <span
                aria-hidden="true"
                className="mx-0.5 h-2.5 w-2.5 shrink-0 rounded-full border border-muted/60"
              />
            )}
            <span>{rule.passed ? rule.label : rule.suggestion}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
