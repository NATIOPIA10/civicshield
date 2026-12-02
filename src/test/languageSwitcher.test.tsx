import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LanguageSwitcher } from "../components/LanguageSwitcher";
import StaffLogin from "../pages/StaffLogin";
import i18n from "../i18n";

describe("LanguageSwitcher", () => {
  afterEach(async () => {
    await i18n.changeLanguage("en");
    vi.restoreAllMocks();
  });

  it("shows the active language, switches languages, and closes on Escape or outside click", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 204 }));
    const user = userEvent.setup();

    render(
      <I18nextProvider i18n={i18n}>
        <div>
          <LanguageSwitcher />
          <button type="button">Outside</button>
        </div>
      </I18nextProvider>,
    );

    const trigger = screen.getByRole("button", { name: "Language" });
    expect(trigger).toHaveTextContent("English");
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    await user.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");

    const optionsRegion = screen.getByRole("region", { name: "Language options" });
    expect(optionsRegion).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /English/i, pressed: true })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Afaan Oromoo/i }));
    expect(i18n.language).toBe("om");
    expect(screen.queryByRole("region", { name: "Filannoowwan afaanii" })).not.toBeInTheDocument();

    const updatedTrigger = screen.getByRole("button", { name: "Afaan" });
    expect(updatedTrigger).toHaveTextContent("Afaan Oromoo");

    await user.click(updatedTrigger);
    expect(screen.getByRole("region", { name: "Filannoowwan afaanii" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("region", { name: "Filannoowwan afaanii" })).not.toBeInTheDocument();

    await user.click(updatedTrigger);
    expect(screen.getByRole("region", { name: "Filannoowwan afaanii" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Outside" }));
    expect(screen.queryByRole("region", { name: "Filannoowwan afaanii" })).not.toBeInTheDocument();
  });

  it("lets staff switch language from the staff sign-in screen", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 204 }));
    const user = userEvent.setup();

    render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <StaffLogin onLogin={() => {}} />
        </MemoryRouter>
      </I18nextProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Language" }));
    await user.click(screen.getByRole("button", { name: /አማርኛ/i }));
    expect(i18n.language).toBe("am");
    expect(screen.getByRole("heading", { name: "የሰራተኞች መግቢያ" })).toBeInTheDocument();
  });

  it("switches to Gedeoffa (drs) independently on staff sign-in", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 204 }));
    const user = userEvent.setup();

    render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <StaffLogin onLogin={() => {}} />
        </MemoryRouter>
      </I18nextProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Language" }));
    await user.click(screen.getByRole("button", { name: /Gedeoffa/i }));
    expect(i18n.language).toBe("drs");
    expect(localStorage.getItem("civicshield-language")).toBe("drs");
    expect(screen.getByRole("heading", { name: "Loosaanootu eela" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Affo" })).toHaveTextContent("Gedeoffa");
  });
});
