// 部署時由 Vercel 執行：把網站檔案複製到 dist/，並把 content/posts/*.json 整理成 data/posts.json
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const out = "dist";
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "data"), { recursive: true });

for (const p of ["index.html", "robots.txt", "css", "js", "images", "content"]) {
  if (existsSync(p)) cpSync(p, join(out, p), { recursive: true });
}
rmSync(join(out, "content", "posts"), { recursive: true, force: true });

const dir = join("content", "posts");
const posts = existsSync(dir)
  ? readdirSync(dir).filter(f => f.endsWith(".json")).map(f => {
      try { return { slug: f.replace(/\.json$/, ""), ...JSON.parse(readFileSync(join(dir, f), "utf8")) }; }
      catch (e) { console.warn("略過無法讀取的文章：" + f); return null; }
    }).filter(p => p && p.title && !p.draft)
  : [];
posts.sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
writeFileSync(join(out, "data", "posts.json"), JSON.stringify(posts));
console.log(`完成：${posts.length} 篇文章`);
