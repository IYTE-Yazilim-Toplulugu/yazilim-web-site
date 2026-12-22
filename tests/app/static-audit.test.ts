import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";

const ROOT = process.cwd();
const IGNORED_DIRS = new Set(["node_modules", ".next", ".git"]);

function walkTsFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkTsFiles(full));
    } else if (entry.isFile() && /\.(ts|tsx|js|jsx|mjs|cjs)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results.sort();
}

function stripComments(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "");
}

describe("Senaryo 24: Statik denetim", () => {
  it("hicbir 'use client' dosyasi *_server_util veya lib/supabase/supabase import etmez", () => {
    const dirs = ["app", "components", "hooks", "utils", "lib"];
    const violations: string[] = [];

    for (const d of dirs) {
      for (const file of walkTsFiles(path.join(ROOT, d))) {
        const raw = readFileSync(file, "utf8");
        const clean = stripComments(raw);
        if (!/^\s*["']use client["']/.test(clean)) continue;

        const importRe =
          /(?:import\s+[\s\S]*?from\s*|import\s*\(|require\s*\()\s*["']([^"']+)["']/g;
        let match: RegExpExecArray | null;
        while ((match = importRe.exec(clean)) !== null) {
          const target = match[1];
          if (
            /_server_util\b/.test(target) ||
            /lib\/supabase\/supabase\b/.test(target)
          ) {
            violations.push(`${path.relative(ROOT, file)} -> ${target}`);
          }
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it("utils/ ve lib/ altinda 'use server' ile baslayan dosya yoktur", () => {
    const violations: string[] = [];

    for (const d of ["utils", "lib"]) {
      for (const file of walkTsFiles(path.join(ROOT, d))) {
        const raw = readFileSync(file, "utf8");
        const clean = stripComments(raw);
        if (/^\s*["']use server["']/.test(clean)) {
          violations.push(path.relative(ROOT, file));
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it("app/blog/(server)/blog_user_get.tsx dosyasi yoktur", () => {
    const target = path.join(ROOT, "app", "blog", "(server)", "blog_user_get.tsx");
    expect(existsSync(target)).toBe(false);
  });
});

describe("Senaryo 18: Eski giris akisi kalintilari", () => {
  it("S18: app, components, lib, utils altinda postMessage/onmessage/yazilim-web-site-kayit yoktur; lib/auth.ts ve app/logout/page.tsx yoktur", () => {
    const violations: string[] = [];

    for (const d of ["app", "components", "lib", "utils"]) {
      for (const file of walkTsFiles(path.join(ROOT, d))) {
        const raw = readFileSync(file, "utf8");
        if (/postMessage|onmessage|yazilim-web-site-kayit/.test(raw)) {
          violations.push(path.relative(ROOT, file));
        }
      }
    }

    const removedFiles = [
      path.join("lib", "auth.ts"),
      path.join("app", "logout", "page.tsx"),
    ].filter((rel) => existsSync(path.join(ROOT, rel)));

    expect(violations).toEqual([]);
    expect(removedFiles).toEqual([]);
  });
});

describe("Grup 4: Service key ve temizlik", () => {
  it("G4-10 service key modulu server-only ile baslar", () => {
    const file = path.join(ROOT, "lib", "supabase", "supabase.ts");
    const clean = stripComments(readFileSync(file, "utf8")).trimStart();

    expect(clean).toMatch(/^import\s+["']server-only["']\s*;?/);
  });

  it("G4-11 app, components, hooks, lib, utils altinda NEXT_PUBLIC_ ile baslayip SERVICE ya da SECRET iceren degisken yoktur", () => {
    const violations: string[] = [];
    const pattern = /\bNEXT_PUBLIC_[A-Z0-9_]*(?:SERVICE|SECRET)[A-Z0-9_]*\b/g;

    for (const d of ["app", "components", "hooks", "lib", "utils"]) {
      for (const file of walkTsFiles(path.join(ROOT, d))) {
        const clean = stripComments(readFileSync(file, "utf8"));
        const matches = clean.match(pattern);
        if (matches) {
          for (const match of matches) {
            violations.push(`${path.relative(ROOT, file)} -> ${match}`);
          }
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it("G4-12 app/api/notifications/route.ts yoktur ve kodda resend paketini import eden dosya kalmamistir", () => {
    const removedFile = path.join(
      ROOT,
      "app",
      "api",
      "notifications",
      "route.ts"
    );
    expect(existsSync(removedFile)).toBe(false);

    const violations: string[] = [];
    const importRe =
      /(?:import\s+[\s\S]*?from\s*|import\s*\(|import\s+|require\s*\()\s*["']([^"']+)["']/g;

    for (const d of ["app", "components", "hooks", "lib", "utils"]) {
      for (const file of walkTsFiles(path.join(ROOT, d))) {
        const clean = stripComments(readFileSync(file, "utf8"));
        let match: RegExpExecArray | null;
        while ((match = importRe.exec(clean)) !== null) {
          const target = match[1];
          if (target === "resend" || target.startsWith("resend/")) {
            violations.push(`${path.relative(ROOT, file)} -> ${target}`);
          }
        }
      }
    }

    expect(violations).toEqual([]);
  });
});

describe("Cikis yalniz POST form ile yapilir", () => {
  it("S17c: hicbir href /logout'a gitmez; header'da POST /logout formu vardir", () => {
    const violations: string[] = [];
    for (const d of ["app", "components"]) {
      for (const file of walkTsFiles(path.join(ROOT, d))) {
        const clean = stripComments(readFileSync(file, "utf8"));
        if (/href=(?:"\/logout|\{[^}]*["'`]\/logout)/.test(clean))
          violations.push(path.relative(ROOT, file));
      }
    }
    expect(violations).toEqual([]);

    const header = readFileSync(
      path.join(ROOT, "components", "responsive-header.tsx"),
      "utf8"
    );
    expect(header).toMatch(/<form action="\/logout" method="post"/);
  });
});
