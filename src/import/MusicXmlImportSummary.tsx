/**
 * What a MusicXML file holds, and what the import will leave out (spec §17):
 * the track and note counts and the ignored-elements report. Unsupported but
 * valid elements are always skipped safely and reported, never silently
 * dropped and never blocking.
 */
import { InfoBox, Text } from '@sudobility/ui/components';
import { allNotes } from '@sudobility/music_types';
import type { Score } from '@sudobility/music_types';
import { IS_WEB, Region } from '../controls';
import { useT } from '../host';

export type MusicXmlImportSummaryProps = {
  score: Score;
  warnings: readonly string[];
};

export function MusicXmlImportSummary({
  score,
  warnings,
}: MusicXmlImportSummaryProps) {
  const t = useT();
  const summary = t('importXml.summary', {
    tracks: score.tracks.length,
    notes: allNotes(score).length,
  });
  if (IS_WEB) {
    return (
      <>
        <Text size='sm' weight='medium'>
          {summary}
        </Text>
        {warnings.length > 0 ? (
          <>
            <Text as='p' size='sm' color='muted'>
              {t('importXml.skipped')}
            </Text>
            <Region
              aria-label={t('importXml.warnings')}
              className='flex flex-col gap-1'
            >
              {warnings.map(warning => (
                <InfoBox key={warning} variant='warning' size='sm'>
                  {warning}
                </InfoBox>
              ))}
            </Region>
          </>
        ) : (
          // `InfoBox`, not a hand-mixed green: the theme's status colours,
          // which follow dark mode.
          <InfoBox variant='success' size='sm'>
            {t('importXml.allSupported')}
          </InfoBox>
        )}
      </>
    );
  }
  return (
    <>
      <Text>{summary}</Text>
      {warnings.length ? (
        <Region
          aria-label={t('importXml.warnings')}
          className='flex flex-col gap-1'
        >
          <Text>{t('importXml.skipped')}</Text>
          {warnings.map((warning, index) => (
            <Text key={index}>{warning}</Text>
          ))}
        </Region>
      ) : (
        <Text>{t('importXml.allSupported')}</Text>
      )}
    </>
  );
}
