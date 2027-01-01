import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  plugins: [tsconfigPaths()],
  // Next.js gibi: .tsx dosyalarında React import etmek gerekmesin.
  esbuild: { jsx: "automatic" },
  resolve: {
    alias: {
      "server-only": fileURLToPath(
        new URL(
          "./node_modules/next/dist/compiled/server-only/empty.js",
          import.meta.url
        )
      ),
    },
  },
  test: {
    environment: "node",
    include: ["tests/app/**/*.test.ts"],
  },
});
