/**
 * The score's own title and composer.
 *
 * Distinct from the project name in the title bar, which names the row the
 * score is stored in. This is what travels with the music: it names every
 * exported file and fills MusicXML's work title. Composer is what keeps an
 * exported or published score from being anonymous.
 *
 * Through the store's own action, not by dispatching the command.
 * `setScoreMetadata` trims each field, refuses an empty title, skips a field
 * that has not changed and picks its own undo label; it answers whether it
 * wrote. Whatever it declines, the draft goes back to what the score holds.
 */
import { Box, Text } from '@sudobility/ui/components';
import { selectEditLocked } from '@sudobility/music_editing';
import { useT } from '../host';
import { GenerationChoices, ProjectOriginPanel } from '../generation';
import type { GenerationChoicesProps, ProjectOriginProps } from '../generation';
import { DraftInput } from './controls';
import { EmptyTab, Field } from './Field';
import {
  FIELD_LABEL_CLASS,
  HEADING_CLASS,
  TAB_CLASS,
  TEXT_INPUT_CLASS,
} from './shared';
import type { InspectorStore } from './shared';

export function ScoreTab({
  store,
  generation,
  origin,
}: {
  store: InspectorStore;
  generation?: GenerationChoicesProps;
  origin?: ProjectOriginProps;
}) {
  const t = useT();
  const hasScore = store(s => s.score !== null);
  const title = store(s => s.score?.metadata.title ?? '');
  const composer = store(s => s.score?.metadata.composer ?? '');
  const locked = store(selectEditLocked);

  if (!hasScore)
    return <EmptyTab message={t('inspector.noScore')} tone='foreground' />;

  return (
    <Box className={TAB_CLASS}>
      <Text as='p' className={HEADING_CLASS}>
        {t('inspector.score')}
      </Text>

      <Field label={t('inspector.scoreTitle')}>
        <DraftInput
          value={title}
          always
          {...(locked ? { disabled: true } : {})}
          aria-label={t('inspector.scoreTitle')}
          {...(TEXT_INPUT_CLASS ? { className: TEXT_INPUT_CLASS } : {})}
          onCommit={text => store.getState().setScoreMetadata({ title: text })}
        />
      </Field>

      <Field label={t('inspector.composer')}>
        <DraftInput
          value={composer}
          always
          {...(locked ? { disabled: true } : {})}
          aria-label={t('inspector.composer')}
          {...(TEXT_INPUT_CLASS ? { className: TEXT_INPUT_CLASS } : {})}
          onCommit={text =>
            store.getState().setScoreMetadata({ composer: text })
          }
        />
      </Field>

      {/*
        Under both fields: the sentence is about the score's title *and* the
        name the project is stored under, so it reads as a note on the pair
        rather than as the Title field's own hint.
      */}
      <Text as='p' className={FIELD_LABEL_CLASS}>
        {t('inspector.scoreTitleHint')}
      </Text>

      {origin ? <ProjectOriginPanel {...origin} /> : null}
      {generation ? <GenerationChoices {...generation} /> : null}
    </Box>
  );
}
