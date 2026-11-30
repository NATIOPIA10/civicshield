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
  });

  it("translates public phrases with punctuation", async () => {
    await i18n.changeLanguage("om");
    expect(i18n.getFixedT(null, "public")("Choose the type of problem.")).toBe("Gosa rakkoo filadhu.");
  });
});
