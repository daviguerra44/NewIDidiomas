import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["tests/**/*.cjs", "scripts/**/*.cjs"],
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
  {
    // Static browser entrypoint with hash routing. Next's client router is absent.
    files: ["public/myid-login.js"],
    rules: { "@next/next/no-location-assign-relative-destination": "off" },
  },
  globalIgnores([
    "dist/**",
    ".vinext/**",
    ".wrangler/**",
    ".sites-runtime/**",
    ".code-review-graph/**",
    "public/myid-pdf/**",
    "outputs/**",
    "work/**",
  ]),
]);

export default eslintConfig;
