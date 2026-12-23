import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // The site is exported as files: there is no server that could make smaller pictures.
      "@next/next/no-img-element": "off",
      // What is on this device is only known after the page has opened, so effects have to report it.
      "react-hooks/set-state-in-effect": "off",
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "next-env.d.ts",
    // Shared by all Loadout apps and checked there.
    "src/kit/**",
    // Made by scripts/copy-pdfjs-assets.mjs.
    "public/pdfjs/**",
    "public/workers/**",
  ]),
]);
