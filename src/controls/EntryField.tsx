/**
 * A text field for typing *through* something: the lyric bar walks a line one
 * syllable per note, and has to put the caret back in the field and select
 * the word already there each time it moves.
 *
 * The contract `Input` and its `handle` (focus, and select all its text).
 * Text is taken as typed: no capitalising, no autocorrect, no spell check
 * (autocorrect rewrites the syllables of a hyphenated word).
 *
 * Several lines (a pasted verse) are React Native's line sheet: the same
 * `Input` with `multiline`. The web has no caller for it; there it is the
 * contract `TextArea`, on which the handle does nothing.
 */
import {
  useImperativeHandle,
  useRef,
  type ComponentType,
  type Ref,
} from 'react';
import { Input, TextArea } from '@sudobility/ui/components';
import type {
  InputHandle,
  UiHandler,
  UiKeyboardEvent,
} from '@sudobility/ui/components';
import { IS_WEB } from './bar';

export interface EntryFieldHandle {
  focus(): void;
  /** Selects all of the text, where the platform can. */
  select(): void;
}

export interface EntryFieldProps {
  value: string;
  onChangeText: (text: string) => void;
  /**
   * A key went down in the field (a hardware keyboard). `preventDefault()`
   * keeps the character out of the field on the web; a software keyboard has
   * no key to cancel, so React Native callers watch the text instead.
   */
  onKeyDown?: UiHandler<UiKeyboardEvent>;
  /** Enter / the keyboard's action key on a single-line field. */
  onSubmit?: () => void;
  'aria-label': string;
  autoFocus?: boolean;
  /** Several lines (a pasted verse); Enter then makes a line. */
  multiline?: boolean;
  /** The software keyboard's action key. */
  enterKeyHint?: 'done' | 'go' | 'next';
  className?: string;
  /** Receives the handle. */
  handleRef?: Ref<EntryFieldHandle>;
}

export const EntryField: ComponentType<EntryFieldProps> = ({
  value,
  onChangeText,
  onKeyDown,
  onSubmit,
  autoFocus,
  multiline = false,
  enterKeyHint,
  className,
  handleRef,
  'aria-label': ariaLabel,
}) => {
  const field = useRef<InputHandle | null>(null);
  useImperativeHandle(
    handleRef,
    () => ({
      focus: () => field.current?.focus(),
      select: () => field.current?.select(),
    }),
    []
  );
  const submits = onSubmit !== undefined && !multiline;
  const handleKeyDown = (event: UiKeyboardEvent): void => {
    onKeyDown?.(event);
    if (submits && event.key === 'Enter' && !event.defaultPrevented) onSubmit();
  };
  const keys =
    IS_WEB || onKeyDown || submits ? { onKeyDown: handleKeyDown } : {};
  // The web's spell-check switch; React Native's keyboard has autocorrect only.
  const spelling = IS_WEB ? { spellCheck: false } : {};

  if (multiline && IS_WEB)
    return (
      <TextArea
        value={value}
        onChange={(next: string) => onChangeText(next)}
        rows={4}
        autoCapitalize='none'
        autoCorrect='off'
        {...spelling}
        aria-label={ariaLabel}
        {...keys}
        {...(className ? { className } : {})}
      />
    );
  return (
    <Input
      handle={field}
      value={value}
      {...(autoFocus ? { autoFocus: true } : {})}
      {...(multiline ? { multiline: true } : {})}
      autoCapitalize='none'
      autoCorrect='off'
      {...spelling}
      aria-label={ariaLabel}
      {...(enterKeyHint ? { enterKeyHint } : {})}
      onChange={event => onChangeText(event.target.value)}
      {...keys}
      {...(className ? { className } : {})}
    />
  );
};
