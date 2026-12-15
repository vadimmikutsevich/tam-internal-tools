import js from "@eslint/js";
import globals from "globals";

export default [
  { ignores: ["src/web/dist/**"] },
  js.configs.recommended,
  {
    files: ["**/*.{cjs,mjs}"],
    rules: { "no-unused-vars": ["error", { ignoreRestSiblings: true }] },
    languageOptions: { globals: globals.node },
  },
  {
    files: ["src/web/client/**/*.{js,jsx}"],
    languageOptions: { globals: globals.browser, parserOptions: { ecmaFeatures: { jsx: true } } },
  },
];
