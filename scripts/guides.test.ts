import { describe, expect, it } from "vitest";
import { UPDATED, renderGuides } from "./guides";

const bundle = renderGuides();

describe("guides", () => {
  it("公開するページ数と slug が重複しない", () => {
    expect(bundle.pages.length).toBe(5);
    const slugs = bundle.pages.map((page) => page.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("各ページの head が canonical・OGP・index を持つ", () => {
    for (const page of bundle.pages) {
      expect(page.html).toContain(`<link rel="canonical" href="https://tonbiattack.github.io/brutal-filter/guides/${page.slug}/">`);
      expect(page.html).toContain('<meta property="og:title"');
      expect(page.html).toContain('<meta name="robots" content="index,follow">');
      expect(page.html).not.toContain("noindex");
      expect(page.html.match(/<h1>/g)).toHaveLength(1);
      expect(page.html).not.toContain("NaN");
      expect(page.html).not.toContain("undefined");
    }
  });

  it("各ページに本編への条件付きリンクがある", () => {
    for (const page of bundle.pages) {
      expect(page.html).toMatch(/href="\.\.\/\.\.\/\?s=(male|female)&amp;a=\d+-\d+&amp;p=\d+&amp;m=\w+/);
    }
  });

  it("一覧と sitemap が全ページを含み、Play を含めない", () => {
    for (const page of bundle.pages) {
      expect(bundle.sitemap).toContain(`https://tonbiattack.github.io/brutal-filter/guides/${page.slug}/`);
      expect(bundle.index.html).toContain(`./${page.slug}/`);
    }
    expect(bundle.sitemap).not.toContain("/play/");
    expect(bundle.sitemap).toContain(`<lastmod>${UPDATED}</lastmod>`);
  });

  it("本文に根拠・限界の説明がある", () => {
    for (const page of bundle.pages) {
      expect(page.html).toContain("出典");
      expect(page.html).toContain("実測の人数ではありません");
    }
  });

  it("推計値が数値として読める", () => {
    const html = bundle.pages[0].html;
    const figures = html.match(/\d[\d,]*万?人/g) ?? [];
    expect(figures.length).toBeGreaterThan(0);
  });
});
