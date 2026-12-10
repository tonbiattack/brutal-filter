import { describe, expect, it } from "vitest";
import { readLanguage } from "./i18n";

describe("readLanguage", () => {
  it("URL の lang=en を優先する", () => {
    expect(readLanguage("?lang=en")).toBe("en");
  });

  it("URL の lang=ja は日本語", () => {
    expect(readLanguage("?lang=ja")).toBe("ja");
  });

  it("未知の言語コードは日本語に落とす", () => {
    expect(readLanguage("?lang=fr")).toBe("ja");
  });

  it("指定が無ければ日本語", () => {
    expect(readLanguage("?s=male&a=2-3")).toBe("ja");
  });
});
