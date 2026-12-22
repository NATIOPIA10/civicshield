import {
  ETHIOPIA_COUNTRY_CODE,
  ETHIOPIA_PHONE_DIGITS,
  extractEthiopianPhoneDigits,
} from "../accountValidation";

interface EthiopianPhoneInputProps {
  id: string;
  value: string;
  onChange: (fullValue: string) => void;
  invalid?: boolean;
  disabled?: boolean;
}

export function EthiopianPhoneInput({
  id,
  value,
  onChange,
  invalid = false,
  disabled = false,
}: EthiopianPhoneInputProps) {
  const digits = extractEthiopianPhoneDigits(value);

  const handleChange = (raw: string) => {
    const nextDigits = extractEthiopianPhoneDigits(raw);
    onChange(nextDigits ? `${ETHIOPIA_COUNTRY_CODE}${nextDigits}` : "");
  };

  return (
    <div className="mt-1">
      <div
        className={`flex overflow-hidden rounded-lg border bg-surface shadow-sm transition-colors focus-within:border-civic ${
          invalid ? "border-alert" : "border-line"
        } ${disabled ? "opacity-60" : ""}`}
      >
        <span
          aria-hidden="true"
          className="inline-flex shrink-0 select-none items-center border-r border-line bg-paper px-3 font-mono text-sm font-semibold text-ink"
        >
          {ETHIOPIA_COUNTRY_CODE}
        </span>
        <input
          id={id}
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          maxLength={ETHIOPIA_PHONE_DIGITS + 4}
          placeholder="912345678"
          value={digits}
          disabled={disabled}
          aria-invalid={invalid || undefined}
          onChange={(e) => handleChange(e.target.value)}
          className="min-w-0 flex-1 bg-transparent px-3.5 py-2.5 font-mono text-base text-ink outline-none placeholder:text-muted/60"
        />
      </div>
      <p className="mt-1 flex items-center justify-between text-xs text-muted">
        <span>Starts with +251; enter the remaining 9 digits.</span>
        <span
          className={`font-mono font-semibold ${
            digits.length === ETHIOPIA_PHONE_DIGITS ? "text-civic" : "text-muted"
          }`}
        >
          {digits.length}/{ETHIOPIA_PHONE_DIGITS}
        </span>
      </p>
    </div>
  );
}
