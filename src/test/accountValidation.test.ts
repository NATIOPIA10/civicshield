import { describe, expect, it } from "vitest";
import {
  evaluatePasswordStrength,
  extractEthiopianPhoneDigits,
  formatEthiopianPhone,
  generateStrongPassword,
  sanitizeFullNameInput,
  validateEmailAddress,
  validateEthiopianPhone,
  validateFullName,
  validateStrongPassword,
  validateUniqueUsername,
} from "../accountValidation";

describe("accountValidation", () => {
  it("accepts letters and single spaces in full names and rejects numbers/symbols", () => {
    expect(validateFullName("Sara Bekele")).toBeNull();
    expect(validateFullName("abebe")).toBeNull();
    expect(validateFullName("Abebe123")).not.toBeNull();
    expect(validateFullName("Abebe_Kebede")).not.toBeNull();
    expect(validateFullName("   ")).not.toBeNull();
    expect(sanitizeFullNameInput("Abebe 123@Kebede!")).toBe("Abebe Kebede");
  });

  it("enforces Ethiopian +251 prefix with exactly 9 digits", () => {
    expect(extractEthiopianPhoneDigits("+251911223344")).toBe("911223344");
    expect(extractEthiopianPhoneDigits("0911223344")).toBe("911223344");
    expect(extractEthiopianPhoneDigits("911223344999")).toBe("911223344");
    expect(formatEthiopianPhone("911223344")).toBe("+251911223344");
    expect(validateEthiopianPhone("+251911223344")).toBeNull();
    expect(validateEthiopianPhone("+25191122")).not.toBeNull();
    expect(validateEthiopianPhone("0911223344")).not.toBeNull();
    expect(validateEthiopianPhone("")).not.toBeNull();
  });

  it("validates email format and uniqueness", () => {
    expect(validateEmailAddress("sara@example.com", ["other@example.com"])).toBeNull();
    expect(validateEmailAddress("sara@example")).not.toBeNull();
    expect(validateEmailAddress("not-an-email")).not.toBeNull();
    expect(validateEmailAddress("taken@example.com", ["TAKEN@example.com"])).not.toBeNull();
    expect(validateEmailAddress("")).not.toBeNull();
  });

  it("enforces unique usernames without spaces", () => {
    expect(validateUniqueUsername("sara_water", ["admin", "provider_water"])).toBeNull();
    expect(validateUniqueUsername("ADMIN", ["admin"])).not.toBeNull();
    expect(validateUniqueUsername("sara bekele", [])).not.toBeNull();
    expect(validateUniqueUsername("", [])).not.toBeNull();
  });

  it("detects weak passwords, suggests fixes, and generates strong passwords", () => {
    const weak = evaluatePasswordStrength("abc");
    expect(weak.isStrong).toBe(false);
    expect(weak.level).toBe("weak");
    expect(weak.suggestions.length).toBeGreaterThan(0);

    const medium = evaluatePasswordStrength("longenough1");
    expect(medium.isStrong).toBe(false);
    expect(medium.suggestions).toEqual(
      expect.arrayContaining([
        "Add an uppercase letter (A–Z)",
        "Add a special character (e.g. !@#$%&*)",
      ])
    );

    expect(validateStrongPassword("Strong!234")).toBeNull();
    const generated = generateStrongPassword(12);
    expect(evaluatePasswordStrength(generated).isStrong).toBe(true);
    expect(validateStrongPassword(generated)).toBeNull();
  });
});
