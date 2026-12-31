/**
 * Platform services the host app registers once, before it renders.
 *
 * The library is one source for web and React Native, so it holds no browser
 * or React Native code. What a component needs from the platform that
 * `@sudobility/ui` does not provide (the OS colour scheme, theme ink as
 * values, the device's size class, whether the app is in front, the audio
 * services) is asked of the host through this registry, the same way
 * `setFileServices` of `@sudobility/ui/components` works:
 *
 *     setMusicServices({ appearance, foreground, audioOutputs, … });
 *
 * Each app registers its own in `src/config/musicUi.tsx`. Every service is
 * optional; the defaults (stated on each field) are what a host with nothing
 * to say gets. A registry rather than provider props because several are read
 * outside React (a poll timer, a module-level port, an event handler).
 */
import type { ForegroundPort } from '@sudobility/music_client';
import type { GroovePreview } from '@sudobility/music_lib';

// ---------------------------------------------------------------- theme ink

/**
 * The theme's inks, for a drawing that takes its colour as a value.
 *
 * A web glyph inherits `currentColor` from a colour class; an icon on React
 * Native is handed a literal colour, which is exactly what cannot follow the
 * theme. So a glyph names a *tone*: the class is `INK_CLASS`, the value is
 * `useInk()` (`src/theme/ink.ts`).
 */
export type InkTone =
  /** Ordinary ink: a glyph on the bar's own surface. */
  | 'foreground'
  /** Ink on a filled toggle, whose chip is `bg-primary`. */
  | 'onPrimary'
  /** Present but not the subject: a readout, a hint. */
  | 'muted'
  /** A glyph whose control is on. */
  | 'primary'
  /** The unfilled part of a track: a groove, a rule. */
  | 'border';

export type Ink = Readonly<Record<InkTone, string>>;

// ------------------------------------------------------------- appearance

/** What the operating system says about appearance. */
export type SystemColorScheme = 'light' | 'dark';

export interface SystemAppearance {
  /** The OS colour scheme right now. */
  getSystemColorScheme(): SystemColorScheme;
  /** Calls back when the OS colour scheme changes; returns the unsubscribe. */
  subscribeSystemColorScheme(onChange: () => void): () => void;
  /** Whether the reader asked for reduced motion. */
  prefersReducedMotion(): boolean;
}

// ------------------------------------------------------------ form factor

/**
 * The device's size class: what kind of screen the editor is on. React
 * Native asks the design system (the screen's shortest side, the idiom); a
 * browser window is a desktop surface whatever its width (its bars scroll
 * rather than collapse).
 */
export type FormFactor = 'phone' | 'tablet' | 'desktop';

// ----------------------------------------------------------- audio outputs

/**
 * The audio outputs the synth can be routed to: a service, not UI. The web
 * app asks the browser (`enumerateDevices`, `AudioContext.setSinkId` through
 * the player, the browser's own chooser where it has one); a React Native
 * app asks the desktop synths (`music_synth_rn`: CoreAudio on macOS, WASAPI
 * on Windows) and has none on a phone. The control over it
 * (`transport/AudioOutputSelect`) is written once.
 */
export interface AudioOutputDevice {
  id: string;
  /** The device's own name; empty where the platform does not say. */
  name: string;
  /** The system default output, named by the control ("System default"). */
  isDefault?: boolean;
}

export interface AudioOutputs {
  /**
   * Whether this platform's synth can be routed to a chosen output at all.
   * The control renders nothing where it cannot, and a host that gives the
   * control a labelled row asks this first.
   */
  supported(): boolean;
  /**
   * Every output that can be chosen, the system default included where the
   * platform has one to name.
   */
  list(): Promise<AudioOutputDevice[]>;
  /** The id of the output in use (the default's id when none was chosen). */
  selected(): string;
  /** Routes the synth to an output; rejects when it cannot. */
  select(id: string): Promise<void>;
  /** Whether the platform has a chooser of its own (a browser's `selectAudioOutput`). */
  canChoose(): boolean;
  /** Opens that chooser: resolves the chosen device's id, or `null`. */
  choose(): Promise<string | null>;
  /** Calls back when the set of outputs changes; returns the unsubscribe. */
  onDevicesChange(listener: () => void): () => void;
  /**
   * Says a failure the control has no place to show: an alert on React
   * Native. Nothing on the web, whose trigger tooltip says it.
   */
  reportFailure(title: string, message: string): void;
}

// ---------------------------------------------------------- groove audition

/**
 * Hearing two bars of a groove before asking for it. The sound comes from a
 * different place per host: the web app synthesises the kit on an
 * `AudioContext` of its own (the editor's engine may not be loaded); a React
 * Native app plays it through the music player it already has, on the kit
 * the score uses.
 */
export interface GrooveAuditionOptions {
  /** The kit's MIDI program (React Native plays the score's own kit). */
  program: number;
  bpm: number;
  /** Called when the two bars have played out (not when cancelled). */
  onFinish: () => void;
}

export interface GrooveAudition {
  /** Settles once the audition is sounding; rejects when it cannot. */
  ready: Promise<void>;
  /** Stops it now, sounding or not. Safe to call twice. */
  cancel: () => void;
}

/** Starts an audition. Throws when there is nothing to play it on. */
export type StartGrooveAudition = (
  groove: GroovePreview,
  options: GrooveAuditionOptions
) => GrooveAudition;

// ---------------------------------------------------------------- registry

export interface MusicServices {
  /**
   * Theme ink as colour values for a resolved mode (`ThemeModeProvider`).
   * React Native hosts pass the design tokens as hex. Default: every tone is
   * `currentColor`, which a web glyph inherits from its tone's class.
   */
  resolveInk?: (mode: 'light' | 'dark') => Ink;
  /** OS colour scheme and reduced motion. Default: light, motion allowed. */
  appearance?: SystemAppearance;
  /**
   * The device's size class, as a hook (React Native: the design system's
   * `useFormFactor`). Register it before the first render and never swap it.
   * Default: `desktop`.
   */
  useFormFactor?: () => FormFactor;
  /**
   * Whether the app is what the reader is looking at (`document.hidden` on
   * the web, `AppState` on React Native). Default: always in front.
   */
  foreground?: ForegroundPort;
  /** Audio output routing. Default: unsupported (the control draws nothing). */
  audioOutputs?: AudioOutputs;
  /** The groove audition. Default: throws (there is nothing to play it on). */
  startGrooveAudition?: StartGrooveAudition;
  /**
   * Whether a text field has the keyboard focus, where the platform has no
   * focused element to ask (React Native: `TextInput.State`). Default: no.
   */
  textInputFocused?: () => boolean;
}

let services: MusicServices = {};

/**
 * Registers (merges in) the host's platform services. Call it at module load
 * of the app's `src/config/musicUi.tsx`, before anything renders.
 */
export function setMusicServices(next: MusicServices): void {
  services = { ...services, ...next };
}

/** The registered services (internal to the library and its tests). */
export function musicServices(): Readonly<MusicServices> {
  return services;
}

/** Forgets every registered service (tests). */
export function resetMusicServices(): void {
  services = {};
}
