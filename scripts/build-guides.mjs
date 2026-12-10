import { build } from "esbuild";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

const root = process.cwd();
const outfile = join(root, "node_modules", ".cache", "brutal-filter-guides.mjs");

await mkdir(dirname(outfile), { recursive: true });
await build({
  entryPoints: [join(root, "scripts", "guides.ts")],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  outfile,
  logLevel: "warning",
});

const { renderGuides } = await import(`${pathToFileURL(outfile).href}?t=${Date.now()}`);
const bundle = renderGuides();

const dist = join(root, "dist");
for (const page of bundle.pages) {
  const directory = join(dist, "guides", page.slug);
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, "index.html"), page.html, "utf8");
}
await mkdir(join(dist, "guides"), { recursive: true });
await writeFile(join(dist, "guides", "index.html"), bundle.index.html, "utf8");
await writeFile(join(dist, "sitemap.xml"), bundle.sitemap, "utf8");

console.log(`guides: ${bundle.pages.length} pages, index, sitemap`);
