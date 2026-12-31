# @sudobility/music_ui

The editor UI of ScoreSmith / Moosiac for the web app (`music_app`) and the
React Native apps (`music_app_rn`, `music_player_app_rn`): the editor shell,
editing and transport bars, inspector, score view, piano keyboard, spatial
stage, print, generation, snapshots, mixer, notation icons and controls.

One source: each feature is written once on `@sudobility/ui` and every app
imports it from the package root, the only entry (no `./web`, no `./native`).
That includes the editor arrangement itself (`AppLayout`, one layout for the
web app and both React Native apps), the score sheet (`ScoreEditorView` on
the layered canvas), the import flows, the New Project fields and the print
page. There are no platform pairs: every component is written against the
`@sudobility/ui` contract (`@sudobility/components` >= 5.3.88,
`@sudobility/components-rn` >= 1.0.169), with a platform branch only where
the two behave differently.

It replaces the web-only `@sudobility/music_ui` (up to 0.0.24) and
`@sudobility/music_ui_rn`.

Routing, data fetching, auth and locales stay in the app. The app mounts
`MusicUiProvider` once, passing its texts (keyed as its i18n keys, grouped by
the first key segment), the language tag, a plural-category function, and
its icon set (`icons`: heroicons on the web, `react-native-heroicons` on
React Native), and optionally `navigate` / `notify`. A React Native host also
mounts `ThemeModeProvider`. Without texts the library reads in English.

This is a library: it has no dev server. The web resolves `dist/`; Metro reads
`src/`. Published (restricted) to GitHub Packages.

## Commands

| Command | What it does |
| --- | --- |
| `bun run build` | `tsc -p tsconfig.build.json`, then `scripts/fix-esm-imports.mjs` |
| `bun run typecheck` | `tsc --noEmit` |
| `bun run lint` | `eslint src tests` |
| `bun run format` / `format:check` | Prettier over `src` and `tests` |
| `bun run test:unit` | `vitest run` (jsdom) |
| `bun run verify` | format check, typecheck, lint, tests, build |

`bun install` needs a GitHub token with `read:packages` for the `@sudobility`
scope (see `.npmrc`).

## Consuming it

- Tailwind `content`: web `./node_modules/@sudobility/music_ui/dist/**/*.js`;
  React Native `./node_modules/@sudobility/music_ui/src/**/*.{ts,tsx}` and
  `./node_modules/@sudobility/ui/src/**/*.{ts,tsx}`.
- A macOS React Native app that wants the operating system's pop-up menu
  for the library's anchored menus registers `setMenuPresenter` (of
  `@sudobility/components-rn`) around its native menu module; without one the
  design system draws a card against the control.
- Everything is a peer dependency; the app provides React, the `@sudobility`
  family and, per platform, the optional peers (`react-dom`,
  `@sudobility/components`, heroicons on web; `react-native`, Skia,
  NativeWind, `@sudobility/components-rn` and friends on React Native).
- To try unpublished changes in an app: `bun run build`, then
  `~/projects/ui/scripts/dev-sync.sh . ../music_app` (a `bun install` in the
  app undoes it).

See `CLAUDE.md` for the structure and rules.
