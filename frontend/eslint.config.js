import js from "@eslint/js";
import globals from "globals";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";

// Configuracion plana de ESLint (formato por defecto desde ESLint 9).
// El objetivo es detectar errores reales en el codigo React: variables sin usar,
// imports rotos, hooks mal usados y exports que rompen el Fast Refresh de Vite.
export default [
  {
    ignores: ["dist/**", "node_modules/**"],
  },
  js.configs.recommended,
  {
    files: ["**/*.{js,jsx}"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: globals.browser,
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
    settings: {
      react: { version: "detect" },
    },
    plugins: {
      react,
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...react.configs.recommended.rules,
      ...react.configs["jsx-runtime"].rules,
      ...reactHooks.configs.recommended.rules,
      // El proyecto todavia no usa PropTypes; el contrato de datos vive en la API.
      "react/prop-types": "off",
      // Avisa si un archivo exporta algo que no sea un componente (rompe Fast Refresh).
      "react-refresh/only-export-components": [
        "warn",
        { allowConstantExport: true },
      ],
      // Las paginas cargan datos de la API al montar (useEffect + setLoading).
      // Es el patron habitual de "fetch on mount" y la regla lo marca como error
      // aunque no hay dependencias que provoquen renders en cascada.
      "react-hooks/set-state-in-effect": "off",
      "no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
    },
  },
];
