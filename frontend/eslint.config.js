import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", "dev-dist", "coverage", "node_modules"] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2023,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
      "no-restricted-syntax": [
        "error",
        {
          selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
          message: "Prohibido usar dangerouslySetInnerHTML en Tendyra (regla de seguridad XSS).",
        },
        {
          selector: "AssignmentExpression[left.property.name='innerHTML']",
          message: "Prohibido asignar a innerHTML en Tendyra (regla de seguridad XSS).",
        },
        {
          selector: "AssignmentExpression[left.property.name='outerHTML']",
          message: "Prohibido asignar a outerHTML en Tendyra (regla de seguridad XSS).",
        },
      ],
      "no-restricted-properties": [
        "error",
        {
          property: "dangerouslySetInnerHTML",
          message: "Prohibido usar dangerouslySetInnerHTML en Tendyra.",
        },
        {
          property: "innerHTML",
          message: "Prohibido usar innerHTML en Tendyra.",
        },
      ],
    },
  },
);
