import { afterEach, describe, expect, it } from "vitest";
import i18n from "../i18n";

describe("language selection", () => {
  afterEach(async () => {
    await i18n.changeLanguage("en");
  });

  it("updates shared frontend labels when the language changes", async () => {
    await i18n.changeLanguage("am");
    expect(i18n.t("nav.issues")).toBe("የሕዝብ ችግሮች");

    await i18n.changeLanguage("om");
    expect(i18n.t("nav.issues")).toBe("Rakkoolee uummataa");

    await i18n.changeLanguage("drs");
    expect(i18n.t("nav.issues")).toBe("Mannu hawwa");
    expect(i18n.t("language.label")).toBe("Affo");
    expect(i18n.getFixedT("drs", "public")("Choose the type of problem.")).toBe("Hawwu gosa dori.");
    expect(i18n.getFixedT("drs", "staff")("Staff sign in")).toBe("Loosaanootu eela");
  });

  it("translates public phrases with punctuation", async () => {
    await i18n.changeLanguage("om");
    expect(i18n.getFixedT(null, "public")("Choose the type of problem.")).toBe("Gosa rakkoo filadhu.");
  });

  it("maintains full key parity across en, am, om, and drs locales", () => {
    const enResources = i18n.getDataByLanguage("en") ?? {};
    for (const ns of ["common", "public", "staff"] as const) {
      const enObj = enResources[ns] as Record<string, unknown>;
      const flattenKeys = (obj: Record<string, unknown>, prefix = ""): string[] =>
        Object.entries(obj).flatMap(([k, v]) => {
          const full = prefix ? `${prefix}.${k}` : k;
          return v && typeof v === "object"
            ? flattenKeys(v as Record<string, unknown>, full)
            : [full];
        });
      const expectedKeys = flattenKeys(enObj);
      for (const lang of ["am", "om", "drs"] as const) {
        const langObj = (i18n.getDataByLanguage(lang)?.[ns] ?? {}) as Record<string, unknown>;
        const langKeys = new Set(flattenKeys(langObj));
        const missing = expectedKeys.filter((k) => !langKeys.has(k));
        expect(missing, `Missing ${ns} keys for ${lang}`).toEqual([]);
      }
    }
  });
});
