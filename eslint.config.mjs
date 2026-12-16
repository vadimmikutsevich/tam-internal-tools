import js from "@eslint/js";
import globals from "globals";

export default [
  { ignores: ["**/dist/**", "**/confluence-export/**"] },
  js.configs.recommended,
  {
    files: ["**/*.{cjs,mjs}"],
    rules: { "no-unused-vars": ["error", { ignoreRestSiblings: true }] },
    languageOptions: { globals: globals.node },
  },
  {
    files: ["projects/*/src/web/client/**/*.{js,jsx}"],
    languageOptions: { globals: globals.browser, parserOptions: { ecmaFeatures: { jsx: true } } },
  },
];
