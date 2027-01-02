# music_ui

> **Git policy — never auto-commit or auto-push.** Run `git commit`, `git push`,
> or publish only when the user explicitly asks in that turn.

ScoreSmith / Moosiac's editor UI for its web app (`music_app`) and its React
Native apps (`music_app_rn`, `music_player_app_rn`): **one source**. Each
feature is written once and both apps import it from the package root. The
apps keep routing, data fetching, auth and platform glue, and render these
components with props. Conventions shared by every product `_ui` library:
`~/projects/ui/docs/product-ui-conventions.md`
(`node ~/projects/ui/scripts/check-product-ui.mjs .` checks them).

Per-component behaviour and rationale live in each file's own header — read
it before changing. This file holds only the cross-cutting facts.

## Where things are

One entry: `@sudobility/music_ui` (the package root). There is no `./web`
and no `./native` subpath, no `src/web`, no `src/native`, and no platform
leaf: `src/platform` holds no live file.

| Folder | What |
| --- | --- |
| `src/<area>/` | Everything, written once on `@sudobility/ui/components` and `@sudobility/ui/canvas` (lint enforces it): `layout` (`AppLayout`: the one editor arrangement of all three apps; `ProjectEditor`: the web app's editor workflow around it; `AppBar`, `TitleBar`, `StatusBar`, `Toasts`, bar menus, `panes`: the RN apps' pane / embedded-screen / back-bar rules), `score` (`ScoreEditorView`: the one sheet, editor and read-only; `ScoreSurface` on `CanvasScroller` + `LayeredCanvas`; selection, signals), `transport`, `toolbar` (`EditorToolbar`, `useEditorShortcuts` on `useKeyboardShortcut`), `inspector`, `dialogs`, `generation` (incl. `ScoreSetupFields`, the New Project fields of every app), `snapshots`, `import` (incl. the file import flows on `pickFile` / the host's file chooser), `keyboard`, `tracks`, `print` (`PrintSheet`, `PrintView` / `PrintSystem` over the host's print page, `printSvgPages`: the plan as vector pages for React Native Windows, drawn at pixel ratio 1), `spatial`, `hooks`, `navigation`. Under them: `controls` (`IconButton`, `ToolbarSelect`, `PendingButton`, `Region`, `FieldRow`, `PressableCard`, the form controls, `useContainerSize`, `ControlsSheet`, `OverflowMenu`), `icons` (`ToneIcon`, `NotationIcon`, `InstrumentIcon`, `Glyph` on the contract's `Svg*`), `theme`, `host.tsx`, `services.ts`, `texts.ts`, `icons.tsx`. |

Rules:

- **A component exists once.** `tests/surface-parity.test.ts` fails on a
  subpath export, a `src/web` / `src/native` file, a platform-suffixed file,
  or any live file in `src/platform` (its list of leaves is empty). A platform
  difference inside a shared component is an `IS_WEB` / `UI_PLATFORM` /
  `useFormFactor()` branch (whole class strings per branch: Tailwind scans
  source text) or a prop.
- **No platform code.** No `react-native`, `react-dom`, DOM element or
  browser global anywhere. What a component needs from the
  platform that the contract does not offer is a **host service**
  (`src/services.ts`, below), registered by each app.
- Shared names and props use the web vocabulary (`onClick`, `open`,
  `aria-label`, `store`).
- Every string on screen is inside `Text`; always state `flex flex-row` /
  `flex flex-col` (React Native defaults to column, the web to block).
- Colours are the theme's semantic classes. A drawing that needs a colour
  value names an ink tone (`useInk`, `INK_CLASS`, `tone=` on icons): a class /
  `currentColor` on the web, the host's resolved token on React Native.
  Never a hex. Stated exceptions: the print page is paper (`bg-white
  text-black`), and the piano keys are black and white.
- **Only contract props.** There is no pass-through for a prop the contract
  does not list (`controls/uncontracted.ts` is gone), and no exception: a
  `Switch` is named by `aria-label` on both platforms (React Native's passes
  it on as `accessibilityLabel`).

## Host services (`src/services.ts`)

`setMusicServices({...})`, called once at module load of each app's
`src/config/musicUiServices` (imported by `src/config/musicUi.tsx`):
`resolveInk` (theme ink as values; RN), `appearance` (OS colour scheme,
reduced motion), `useFormFactor` (RN: the design system's hook),
`foreground` (tab hidden / `AppState`), `audioOutputs`,
`startGrooveAudition`, `textInputFocused` (RN). Defaults are stated on each
field (a host with nothing to say gets light, desktop, in front, no audio
routing). Beside it, three registrations the web app makes:
`setKeyboardFocusInDialog` (`toolbar/editorKeys`: a key typed in an open
dialog is the dialog's), `setFileChooser` (`import/file-chooser`: the named,
persistent file input the import flows and e2e drive; default is the
contract's `pickFile`), `setPrintPageHost` (`print/print-page-host`: style
rules, the print canvas, `window.print()`, preferred languages). React
Native apps register `setFileServices({ pickFile })` of
`@sudobility/ui/components` from their document picker, and on macOS
`setMenuPresenter` (of `@sudobility/components-rn`) around their native
`PopupMenuModule`, which is what `ToolbarSelect presentation='popup'` (an
anchored `ActionMenu`) opens through; without one it draws a card.

The library's tests are its web host: `tests/web-host.ts` registers
`tests/web-services.ts` (the same code as `music_app`'s), imported by
`tests/render.tsx`.

## What replaced the platform leaves

There are none left. What each was, for whoever reads an old note:

| Was | Is now |
| --- | --- |
| `PressSurface` + `InkSpinner` | `Pressable` (`aria-busy`, `aria-description`, `ripple`, `onHoverChange`, `dimDisabled`, `onPointerDown/Up/Cancel`) in `controls/ToolButton` and `controls/PressableCard`; `controls/InkSpinner` on `Spinner tone='ink'`. |
| `PlatformSelect` | `NativeSelect` in `controls/OptionSelect`. |
| `ValueRegion` | `Box role='progressbar'` + `aria-value*` in `controls/Region`. |
| `FloatingMenu` | `ActionMenu`: a point `anchor` in `controls/PointerMenu` (web), an element `anchor` (`Box handle`) in `controls/MenuSelect` (`presentation='popup'`, RN). |
| `CheckToggle` | `controls/CheckToggle`: one component, `Checkbox native` on the web and `Switch` on React Native (the owner's rule: a platform's choice of control is a branch, not a pair). |
| `HoldSurface` | `Pressable as='div' capturePointer onPointerCancel` + `dynamicStyle` in `keyboard/PianoKeyboard`. |
| `ScrollPort` | `ScrollArea handle / onScroll / onResize / scrollEnabled / bounces` in `keyboard/KineticViewport`; the overscroll is a `translateX` held in its `Content`. |
| `Reveal` | The contract's `Reveal` in `generation/ScoreSetupFields`. |

Nothing is stated in child-selector or `dark:` classes to make up for a
missing contract prop; each of these is a prop:

- `PointerMenu` (web) is `ActionMenu aria-label={title} density='compact'
  passThrough` on a point `anchor`: named without a drawn heading, a
  pointer's rows, and the page under it stays live. A click elsewhere closes
  the menu **and** lands on its target; a right click elsewhere closes it and
  the target's own context-menu handler opens it again at the new point
  (`ScoreEditorView` mounts the menu per press, so the close and the reopen
  are two state updates in event order and the reopen wins). The menu's
  `onClose(reason)` is passed on as the caller's `onClose` for every reason
  but `'select'`: a choice is reported by `onChoose` alone and closing after
  it is the caller's.
- `InkSpinner` is `Spinner tone='ink'` with no colour class: the ring is
  `currentColor` in light and dark.
- `KineticViewport` is `ScrollArea hideScrollbar centerContent` on both
  platforms: the contract hides the WebKit scrollbar and centres a content
  narrower than the box. On the web the board's parent is therefore the
  contract's `div[data-slot="scroll-area-content"]`, and the scrolling box
  is that row's parent.
- A piano key's cancelled pointer reports its modifier keys
  (`onPointerCancel(event)`), as a lifted one does.
- The macOS apps' `setMenuPresenter` places the system menu from the
  presenter's third argument (the trigger's window box): `anchor.x`,
  `anchor.y + 30`.

### Score surface

`src/score/ScoreSurface.tsx` is one surface for web, Skia and Windows:
`CanvasScroller` over a `LayeredCanvas` with layers `base` (the sheet,
painted only when content or the scroll window changes), `lit` (sounding
notes) and a floating `caret` painted once and moved by
`setLayerTransform` / `setLayerClip` / `animateLayer`. No React state is on
the scroll or paint path. `ScoreEditorView` is the one sheet on every
platform (`readOnly`, `chrome={false}` for a host that draws its own bars,
`pointerGestures` for mouse editing).

- **Caret slot.** `caret?: ComponentType<ScoreCaretProps>` replaces the
  caret layer with a host component. The macOS apps pass their native
  playhead view: on react-native-macos a native-driven animation was
  measured not to reach a view, and `animateLayer` is native-driven there.
  Retire the slot once that is re-measured.
- **Debug handle.** `debugHandle` hands the web app what it publishes as
  `window.__scoresmith` (the bundler-environment gate is the app's).

## Host: texts, language, icons

- Mount `MusicUiProvider` once (`src/config/musicUi.tsx` in each app).
- **Texts are addressed by the apps' i18n key.** The music libraries name
  their labels by key (`option.labelKey`, `styleLabelKey(style)`), so
  components call `const t = useT()` and `t('print.preparing')`,
  `t(option.labelKey)`, `t('editor.bars', { count })`. `t.exists(key)` asks
  whether the *host* has a text (what `hostKey` / `hostHasKey` ask); `t.language` is the language tag. No `i18next` / `react-i18next`
  import anywhere (the checker fails on it).
- `src/texts.ts`: `DEFAULT_MUSIC_TEXTS` (English) by group = the key's first
  segment, name = the rest (`inspector` → `tab.note`), `{name}`
  placeholders, plural forms `<name>_one` / `<name>_other`. The group files
  `src/texts/<group>.ts` are generated from the apps' English locales for
  the keys this source names; a host passes its whole bundle, so label keys
  beyond them resolve from the host. Add a key to the apps' locales and to
  the group file together.
- A test asserts by key: `renderWithHost(ui, { texts: KEY_TEXTS })`
  (`tests/render.tsx`) makes every default text read as its own key.
- Icons: `src/icons.tsx` is the named set (`MusicIconName`). No file here
  imports an icon package: shared code draws `<ToneIcon name size tone>`,
  and each app's host passes its set once (`@heroicons/react` on the web,
  `react-native-heroicons` on React Native, which are handed `size` and
  `color`). A name a host leaves out falls back to a contract icon or a text
  glyph. Notation glyphs are data (`NOTATION_ICONS` of
  `@sudobility/music_types`) replayed by `icons/Glyph`.
- React Native hosts mount `ThemeModeProvider resolved=` (root export) and
  register `resolveInk`, so `useInk` follows dark mode.
- Navigation is by route name: `NavigatorProvider` / `useNavigator`
  (typed over `music_lib`'s `MusicRoutes`); the app supplies the Navigator.

## Other rules

- **No app context.** The per-document store is passed in as a prop (`store`;
  the web bars default to the app-wide store); the store itself is in
  `@sudobility/music_lib`.
- **App concerns are injected seams** (`controller`, `libraryCopy`,
  `midiService`, `renderVoiceRecord`, the score's `caret` slot, safe-area
  `insets` of `AppLayout`, …), not imports.
- **Relative imports only**, never `@/` (that is the consuming app's `src`).
- The print rules (`@media print`) are a string (`src/print/print-css.ts`)
  the host's print page draws into a `<style>`; the package ships no
  stylesheet.

## Tests

- `tests/<area>.<Name>.test.tsx` (vitest, jsdom): the shared components as
  the web renders them. `tests/surface-parity.test.ts`: the one-source
  invariant.
- Tests that render on React Native run under jest in `music_app_rn`
  (`src/music-ui/` and its feature folders), since this library's runner is
  vitest + jsdom.
- `npx tsc --noEmit` checks the web resolution; the React Native resolution
  (no DOM lib) is checked by the RN apps' `bun run typecheck`, which compiles
  this package's `src`.

## Build and consuming

- Build is plain `tsc` (`tsconfig.build.json` leaves out suffixed files); `dist` is what the web resolves, `src` what Metro reads.
- Web app Tailwind `content`:
  `./node_modules/@sudobility/music_ui/dist/**/*.js`. React Native apps:
  `./node_modules/@sudobility/music_ui/src/**/*.{ts,tsx}` and
  `./node_modules/@sudobility/ui/src/**/*.{ts,tsx}`.
- Everything is a peer; what only one platform uses is an optional peer.
- Before a release, test against sibling working trees with
  `~/projects/ui/scripts/dev-sync.sh . ../<app>` (after `bun run build`).
  Never copy a dev-sync script into this repo.

    bun run test:unit   # vitest (never `bun test`)
    bun run verify
