/**
 * Typing words under a melody.
 *
 * A property field per syllable would technically work and nobody would use
 * it: a line of lyrics is one syllable per note, in order, and the only usable
 * way to enter them is to type through the line the way you sing it. So this
 * is a bar rather than a field: it takes over one note at a time, and it
 * advances on what already punctuates a sung line.
 *
 * **Space** ends a word and moves on. **Hyphen** ends a syllable *within* a
 * word and moves on, which is what tells the renderer to draw the hyphen and
 * what MusicXML calls `syllabic`. **Enter** commits and stops. **Escape**
 * abandons the syllable in progress. Shift+Space steps back, because a typo
 * three notes ago should not mean starting the line again.
 *
 * The syllable's own join (begin/middle/end) is derived rather than asked
 * for: a writer knows they are in the middle of "beau-ti-ful", and should not
 * also have to say so.
 *
 * **The rules are music_editing's** (`lyricEntryStep`, `applyLyricStep`,
 * `splitLyricSeparator`), one set for both platforms. What differs is only
 * how a keystroke arrives:
 *
 * - On the web it is a key: `keydown` is read and cancelled, so the space
 *   never reaches the field.
 * - A software keyboard has no key event to cancel (a typed space on a phone
 *   is already a character in the field), so React Native watches the *text*
 *   and asks `splitLyricSeparator` after each change. A separator counts
 *   **anywhere** in the text, as the key does on the web. Explicit Back,
 *   hyphen, space and Done controls sit beside the field because Shift+Space
 *   and Escape are not reachable on a phone at all, and a "paste a line"
 *   sheet lays a finished line on the melody at once: the bar advances on
 *   every space and hyphen, which is exactly wrong for pasting.
 */
import { useEffect, useRef, useState } from 'react';
import {
  Box,
  Button,
  FormModal,
  Text,
  type UiKeyboardEvent,
} from '@sudobility/ui/components';
import type { EditingStoreApi } from '@sudobility/music_editing';
import {
  applyLyricStep,
  distributeLyrics,
  lyricEntryStep,
  lyricTextAt,
  splitLyricSeparator,
} from '@sudobility/music_editing';
import { syllabifyText } from '@sudobility/music_types';
import type {
  LyricEntryState,
  LyricInput,
  LyricLanguage,
  NoteEvent,
} from '@sudobility/music_types';
import { IS_WEB, Region } from '../controls';
import { useT } from '../host';
import { EntryField } from '../controls/EntryField';
import type { EntryFieldHandle } from '../controls/EntryField';
import { FieldSlot } from './field';

/** A line with a Han character sings a syllable per character. */
const HAS_HAN = /[㐀-鿿豈-﫿]/;

export type LyricEntryBarProps = {
  store: EditingStoreApi;
  /** The notes to walk, in tick order. */
  notes: NoteEvent[];
  /** Where to start: the note the caret was on when entry began. */
  startIndex: number;
  /** Keeps the canvas selection on the note currently being edited. */
  onSelectNote?: (noteId: string) => void;
  onClose: () => void;
};

/** The key as an entry input; null for ordinary typing. Shift steps back over a typo. */
function inputFor(event: UiKeyboardEvent): LyricInput | null {
  if (event.key === ' ' || event.key === 'Tab') {
    if (event.shiftKey) return 'back';
    return event.key === ' ' ? 'space' : 'tab';
  }
  if (event.key === '-') return 'hyphen';
  if (event.key === 'Enter') return 'enter';
  if (event.key === 'Escape') return 'escape';
  return null;
}

export function LyricEntryBar({
  store,
  notes,
  startIndex,
  onSelectNote = () => {},
  onClose,
}: LyricEntryBarProps) {
  const t = useT();
  const [index, setIndex] = useState(startIndex);
  const [draft, setDraft] = useState('');
  /**
   * Whether the syllable *before* this one ended in a hyphen. A ref: it is
   * read inside the handlers and changing it must not re-render.
   */
  const continuing = useRef(false);
  const field = useRef<EntryFieldHandle>(null);
  const initializedIndex = useRef<number | null>(null);

  /** The "paste a whole line" sheet (React Native). */
  const [lineOpen, setLineOpen] = useState(false);
  const [line, setLine] = useState('');
  const trackId = notes[0]?.trackId;

  const distribute = (): void => {
    if (!trackId || line.trim() === '') return;
    const language: LyricLanguage = HAS_HAN.test(line) ? 'zh' : 'en';
    // Laid on the melody at once, held notes becoming melismas.
    const { leftover } = distributeLyrics(
      store,
      trackId,
      syllabifyText(line, language)
    );
    if (leftover.length > 0) {
      store.getState().pushToast({
        message: t('editor.lyricsDidNotFit', { count: leftover.length }),
        severity: 'warning',
      });
    }
    setLine('');
    setLineOpen(false);
    onClose();
  };

  useEffect(() => {
    setIndex(startIndex);
    continuing.current = false;
    initializedIndex.current = null;
  }, [notes, startIndex]);

  const note = notes[index];

  useEffect(() => {
    // React Native's field focuses itself (`autoFocus`).
    if (IS_WEB) field.current?.focus();
  }, []);

  /*
    Show what is already written on the note being edited, so walking back over
    a line shows the words rather than blanks.

    Read from the *store*, not from the `notes` prop: that array is a snapshot
    taken when entry began, and every syllable typed since has gone into the
    score without changing it. Stepping back over a word just written showed an
    empty field until this looked at the live score.
  */
  useEffect(() => {
    const id = notes[index]?.id;
    if (!id) return;
    const existing = lyricTextAt(store, id);
    if (initializedIndex.current !== index) {
      initializedIndex.current = index;
      if (draft !== existing) {
        setDraft(existing);
        return;
      }
    }
    // Do not steal the caret while the user is typing a new or edited lyric.
    if (draft !== existing) return;
    field.current?.focus();
    field.current?.select();
    // Runs on a move (index) or an edit (draft) only; `notes`/`store` are read
    // for the current word but must not re-focus the field as they change.
  }, [draft, index]);

  if (!note) return null;

  /** Run one entry input over `text`: the shared step, then the one store write. */
  const perform = (input: LyricInput, text: string): void => {
    const state: LyricEntryState = {
      index,
      count: notes.length,
      continuing: continuing.current,
    };
    const step = lyricEntryStep(state, input, text);
    applyLyricStep(store, notes, step);
    continuing.current = step.state.continuing;
    if (step.close) {
      onClose();
      return;
    }
    onSelectNote(notes[step.state.index].id);
    // A key leaves the field's text to the effect above; a watched text has
    // already taken the separator, so the field is put back to the syllable.
    if (!IS_WEB && step.state.index === index) setDraft(text.trim());
    else setIndex(step.state.index);
  };

  const handleKeyDown = (event: UiKeyboardEvent): void => {
    const input = inputFor(event);
    if (input === null) {
      // Everything else is typing, and must reach the field.
      event.stopPropagation();
      return;
    }
    event.preventDefault();
    // Escape closes entry and goes no further.
    if (input === 'escape') event.stopPropagation();
    perform(input, draft);
  };

  const handleChange = (next: string): void => {
    const { syllable, separator } = splitLyricSeparator(next);
    if (separator === null) {
      setDraft(next);
      return;
    }
    perform(separator, syllable);
  };

  const position = t('editor.lyricNoteOf', {
    current: index + 1,
    total: notes.length,
  });

  if (IS_WEB)
    return (
      <Region
        className='flex items-center gap-2 border-t border-border px-2 py-1.5'
        role='group'
        aria-label={t('editor.lyricEntry')}
      >
        <Text as='span' className='shrink-0 text-xs text-muted-foreground'>
          {position}
        </Text>
        <EntryField
          handleRef={field}
          value={draft}
          aria-label={t('editor.syllable')}
          onChangeText={setDraft}
          onKeyDown={handleKeyDown}
          className='normal-case h-8 flex-1 px-2 text-sm'
        />
        <Text as='span' className='shrink-0 text-xs text-muted-foreground'>
          {t('editor.lyricKeysHint')}
        </Text>
        <Button
          type='button'
          variant='ghost'
          onClick={onClose}
          className='h-8 shrink-0 px-2 text-xs'
        >
          {t('editor.done')}
        </Button>
      </Region>
    );

  return (
    <>
      <Region
        className='border-border flex-row items-center gap-2 border-t px-2 py-1.5'
        role='toolbar'
        aria-label={t('editor.lyricEntry')}
      >
        <Text className='text-muted-foreground shrink-0 text-sm'>
          {position}
        </Text>
        {/* The buttons beside it are touch-target tall: one height, stated,
          as everywhere a field has an action beside it. */}
        <FieldSlot grow>
          <EntryField
            handleRef={field}
            value={draft}
            autoFocus
            enterKeyHint='done'
            aria-label={t('editor.syllable')}
            onChangeText={handleChange}
            onSubmit={() => perform('enter', draft)}
            className='h-full px-2 py-0 text-base'
          />
        </FieldSlot>
        <Button
          variant='ghost'
          onClick={() => perform('back', draft)}
          disabled={index === 0}
          aria-label={t('editor.previousSyllable')}
        >
          {'‹'}
        </Button>
        <Button
          variant='ghost'
          onClick={() => perform('hyphen', draft)}
          aria-label={t('editor.hyphenate')}
        >
          {'-'}
        </Button>
        <Button variant='ghost' onClick={() => perform('space', draft)}>
          {'␣'}
        </Button>
        <Button
          variant='ghost'
          onClick={() => {
            setLine('');
            setLineOpen(true);
          }}
          aria-label={t('editor.distributeLine')}
        >
          {'¶'}
        </Button>
        <Button variant='ghost' onClick={onClose}>
          {t('editor.done')}
        </Button>
      </Region>
      <FormModal
        open={lineOpen}
        title={t('editor.distributeTitle')}
        onClose={() => setLineOpen(false)}
        closeAriaLabel={t('common.closeDialog')}
        actions={[
          {
            label: t('common.cancel'),
            onClick: () => setLineOpen(false),
            variant: 'ghost',
          },
          {
            label: t('editor.distribute'),
            disabled: line.trim() === '' || !trackId,
            onClick: distribute,
          },
        ]}
      >
        <Box className='flex flex-col gap-1'>
          <Text className='text-muted-foreground text-sm'>
            {t('editor.distributeTitle')}
          </Text>
          <EntryField
            value={line}
            onChangeText={setLine}
            multiline
            autoFocus
            aria-label={t('editor.distributeTitle')}
          />
          <Text className='text-muted-foreground text-sm'>
            {t('editor.distributeHint')}
          </Text>
        </Box>
      </FormModal>
    </>
  );
}
