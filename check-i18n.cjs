const fs = require("fs");
const i18n = fs.readFileSync("src/i18n.tsx", "utf8");
const dict = new Set([...i18n.matchAll(/^\s*"([^"]+)":/gm)].map(m => m[1]));
console.log("count", dict.size);
const files = ["src/App.tsx", ...fs.readdirSync("src/components").map(f => "src/components/" + f)].filter(f => f.endsWith(".tsx"));
const missing = new Map();
for (const f of files) for (const m of fs.readFileSync(f, "utf8").matchAll(/tr\("([^"]+)"\)/g)) if (!dict.has(m[1])) missing.set(m[1], f);
console.log(missing.size);
console.log([...missing.entries()].map(([k, f]) => `${k}  <- ${f}`).join("\n"));
