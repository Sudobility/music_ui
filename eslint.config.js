import typescriptEslint from "@typescript-eslint/eslint-plugin";
import typescriptParser from "@typescript-eslint/parser";

export default [
  {
    ignores: [
      "node_modules/**",
      "dist/**",
      "dist-cjs/**",
      "coverage/**",
      "**/*.test.ts",
      "**/*.test.tsx",
      "**/*.spec.ts",
      "**/*.spec.tsx",
      "eslint.config.js",
      "vite.config.ts",
      "vitest.config.ts",
      "scripts/**",
      "tests/**",
    ],
  },
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      parser: typescriptParser,
      parserOptions: {
        ecmaVersion: "latest",
        sourceType: "module",
        project: "./tsconfig.json",
        ecmaFeatures: {
          jsx: true,
        },
      },
      // No window / document / navigator: the source runs on React Native
      // too. Platform services come from @sudobility/ui/components.
      globals: {
        console: "readonly",
      },
    },
    plugins: {
      "@typescript-eslint": typescriptEslint,
    },
    rules: {
      'react-hooks/refs': 'off',
      'react-hooks/use-memo': 'off',
      'react-hooks/incompatible-library': 'off',
      'react-hooks/globals': 'off',
      'react-hooks/error-boundaries': 'off',
      'react-hooks/set-state-in-render': 'off',
      'react-hooks/unsupported-syntax': 'off',
      'react-hooks/config': 'off',
      'react-hooks/gating': 'off',
      'react-hooks/set-state-in-effect': 'off',
      'react-hooks/purity': 'off',
      'react-hooks/static-components': 'off',
      'react-hooks/immutability': 'off',
      'react-hooks/preserve-manual-memoization': 'off',
      'preserve-caught-error': 'off',
      'no-useless-assignment': 'off',
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", caughtErrorsIgnorePattern: "^_" },
      ],
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/explicit-function-return-type": "off",
      "@typescript-eslint/explicit-module-boundary-types": "off",
      "no-console": "off",
      "prefer-const": "error",
      "no-var": "error",
      // One source for web and React Native (CLAUDE.md): only the platform
      // neutral @sudobility/ui, never a platform package or a DOM element.
      "no-restricted-imports": [
        "error",
        {
          paths: [
            "react-dom",
            "react-native",
            "@sudobility/components",
            "@sudobility/components-rn",
            "@sudobility/building_blocks",
            "@sudobility/building_blocks_rn",
            "@sudobility/auth_lib",
            "@sudobility/di_web",
            "@sudobility/di_rn",
            "react-router",
            "react-router-dom",
            "firebase",
            "@sudobility/design",
            "@sudobility/di",
            "react-i18next",
            "i18next",
          ].map((name) => ({
            name,
            message: "Import from @sudobility/ui subpaths (one source for web and React Native); hosts pass texts, icons, navigation and services through the UiProvider (CLAUDE.md).",
          })),
          patterns: [
            {
              group: [
                "@sudobility/components/*",
                "@sudobility/components-rn/*",
                "@sudobility/building_blocks/*",
                "@sudobility/building_blocks_rn/*",
                "@heroicons/*",
                "firebase/*",
                "react-native-*",
                "@react-navigation/*",
              ],
              message: "Platform package: use @sudobility/ui subpaths, or take the piece as a prop.",
            },
          ],
        },
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector: "JSXOpeningElement > JSXIdentifier[name=/^[a-z]/]",
          message: "No DOM elements: use the components of @sudobility/ui/components.",
        },
      ],
      "no-restricted-globals": [
        "error",
        ...["window", "document", "navigator", "location", "localStorage"].map(
          (name) => ({
            name,
            message: "Browser only: use the platform services of @sudobility/ui/components.",
          })
        ),
      ],
    },
  },
  // Platform pairs and platform-only components
  // (docs/product-ui-conventions.md) may use their platform.
  {
    files: ["src/platform/**/*.{ts,tsx}", "src/native/**/*.{ts,tsx}", "src/web/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": "off",
      "no-restricted-syntax": "off",
      "no-restricted-globals": "off",
      "no-undef": "off",
    },
  },
];
