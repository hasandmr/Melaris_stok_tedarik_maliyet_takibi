/**
 * Ortam değişkeni varlık kontrolü — değer yazdırmaz / Supabase’e bağlanmaz.
 *
 *   node scripts/check-env.mjs
 *
 * Exit 0: zorunlu adlar mevcut (veya .env yoksa yalnızca şablon hatırlatması).
 * Exit 1: zorunlu ad eksik.
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

function loadDotEnvLocal() {
  const p = resolve(process.cwd(), ".env.local");
  if (!existsSync(p)) return false;
  const text = readFileSync(p, "utf8");
  for (const line of text.split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i === -1) continue;
    const key = t.slice(0, i).trim();
    let val = t.slice(i + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = val;
  }
  return true;
}

function present(name) {
  return Boolean(process.env[name]?.trim());
}

function hasPublicUrl() {
  return present("NEXT_PUBLIC_SUPABASE_URL") || present("SUPABASE_URL");
}

function hasAnon() {
  return (
    present("NEXT_PUBLIC_SUPABASE_ANON_KEY") || present("SUPABASE_ANON_KEY")
  );
}

const loaded = loadDotEnvLocal();

const rows = [
  ["NEXT_PUBLIC_SUPABASE_URL | SUPABASE_URL", hasPublicUrl()],
  ["NEXT_PUBLIC_SUPABASE_ANON_KEY | SUPABASE_ANON_KEY", hasAnon()],
  ["SUPABASE_SERVICE_ROLE_KEY", present("SUPABASE_SERVICE_ROLE_KEY")],
  ["PRIMARY_OWNER_EMAIL (önerilir)", present("PRIMARY_OWNER_EMAIL")],
  [
    "UPSTASH_REDIS_REST_* (opsiyonel)",
    present("UPSTASH_REDIS_REST_URL") && present("UPSTASH_REDIS_REST_TOKEN"),
  ],
  ["VERCEL (platform)", present("VERCEL")],
];

console.log("Melaris env presence (değerler gösterilmez)");
console.log(
  loaded
    ? "Kaynak: process.env + .env.local (varsa)"
    : "Kaynak: process.env (.env.local yok)",
);
console.log("---");
for (const [label, ok] of rows) {
  console.log(`${ok ? "OK " : "MISS"}  ${label}`);
}

const requiredOk =
  hasPublicUrl() && hasAnon() && present("SUPABASE_SERVICE_ROLE_KEY");

if (!requiredOk) {
  console.log("---");
  console.log(
    "Eksik zorunlu ad(lar) var. .env.example ve Vercel Environment Variables checklist’e bakın.",
  );
  console.log(
    "Bu script Supabase’e bağlanmaz; prod veri yazmaz; secret yazdırmaz.",
  );
  process.exit(1);
}

if (!present("PRIMARY_OWNER_EMAIL")) {
  console.log("---");
  console.log(
    "Uyarı: PRIMARY_OWNER_EMAIL yok — birincil sahip kalkanı uygulanmaz.",
  );
}

console.log("---");
console.log("Zorunlu adlar mevcut.");
process.exit(0);
