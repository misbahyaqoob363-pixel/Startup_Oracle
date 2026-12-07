import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Saved state (session, cached reports, checklists) lives in localStorage, which only exists in the
      // browser. Reading it in a mount effect keeps server and first client render identical, so these
      // post-mount setState calls are intentional. Kept as a warning so new cases are still reviewed.
      "react-hooks/set-state-in-effect": "warn",
    },
  },
  globalIgnores(["screenshot.js"]),
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
