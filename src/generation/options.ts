/**
 * The option lists the generation forms offer, one source for both platforms.
 *
 * What differs is only the shape a platform's select can draw. The web's
 * menu has group headings, so styles sit under their families and
 * instruments under theirs. A React Native select draws no headings, so the
 * same entries arrive flat, each style naming its family
 * (`flatStyleOptions`) and each melodic instrument its family
 * (`generationInstrumentOptionsFlat`). Which styles, which instruments and
 * in which order are music_lib's and music_types' either way.
 */
import { useMemo } from 'react';
import {
  NO_MARK,
  flatStyleOptions,
  groupedStyleOptions,
  styleFamilyLabelKey,
  styleLabelKey,
} from '@sudobility/music_lib';
import {
  GENERATION_INSTRUMENT_GROUPS,
  generationInstrumentOptionsFlat,
} from '@sudobility/music_types';
import { IS_WEB } from '../controls';
import { useT } from '../host';
import type { OptionEntry } from '../controls/OptionSelect';

export type { OptionEntry } from '../controls/OptionSelect';

/** "No style", then every style: under family headings (web), or flat. */
export function useStyleOptions(): readonly OptionEntry[] {
  const t = useT();
  return useMemo<readonly OptionEntry[]>(() => {
    const styleLabel = (style: string): string => t(styleLabelKey(style));
    const familyLabel = (
      family: Parameters<typeof styleFamilyLabelKey>[0]
    ): string => t(styleFamilyLabelKey(family));
    if (!IS_WEB)
      return flatStyleOptions(
        styleLabel,
        familyLabel,
        t.language,
        t('generateScore.noStyle')
      );
    return [
      { value: NO_MARK, label: t('generateScore.noStyle') },
      ...groupedStyleOptions(styleLabel, familyLabel, t.language).map(
        group => ({
          key: group.family,
          label: group.label,
          options: group.options,
        })
      ),
    ];
  }, [t, t.language]);
}

/**
 * The instruments a new part can be written for: voices first, kits next,
 * then the General MIDI families. Grouped under headings on the web; flat on
 * React Native, where `voices: false` leaves the singers out (a part added to
 * an open score there is an instrument).
 */
export function useInstrumentOptions({
  voices = true,
}: { voices?: boolean } = {}): readonly OptionEntry[] {
  const t = useT();
  return useMemo<readonly OptionEntry[]>(() => {
    if (!IS_WEB) return generationInstrumentOptionsFlat({ voices });
    return GENERATION_INSTRUMENT_GROUPS.map(group => ({
      key: group.key,
      // A heading is either a key this product translates (voices, kits) or
      // a family's fixed GM name, printed as it is.
      label: group.labelKey ? t(group.labelKey) : (group.label ?? ''),
      options: group.options,
    }));
  }, [t, voices]);
}
