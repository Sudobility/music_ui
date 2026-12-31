/**
 * What the engine is doing before it can make a sound.
 *
 * The soundfont engine has tens of megabytes to fetch and several seconds of
 * synth setup on the first press of Play, and the engine deliberately does
 * not report `playing` until the synth is up: reporting it early made the
 * caret lie, because it dead-reckons from elapsed real time between position
 * reports and none arrive during the load. That honesty is only affordable if
 * something on screen says what the wait is for; without it, several seconds
 * of a dead-looking Play button is all the reader gets.
 *
 * Its own subscriber, like every position readout in this feature, and for
 * the same reason: the load reports per percent, and read at `TransportBar`'s
 * top level each of those would re-render every control in the bar.
 *
 * Renders nothing when there is nothing to say, so a ready engine costs no
 * space.
 *
 * **Read from the store, not from the player.** The player binding writes the
 * load state into the store it binds (`synthLoad`): the web adapter into the
 * app store, `bindPlayer` into a document's. The percentage is music_types'
 * `synthLoadPercent`: whole, and only while downloading.
 */
import { Text } from '@sudobility/ui/components';
import { synthLoadPercent } from '@sudobility/music_types';
import type { PlaybackLoadState } from '@sudobility/music_types';
import { IS_WEB, Region } from '../controls';
import { useT } from '../host';
import { ToneIcon } from '../icons/ToneIcon';

/** A store that carries the engine's load state: read as a hook. */
export type SynthLoadStore = <U>(
  selector: (state: { synthLoad: PlaybackLoadState }) => U
) => U;

/** The engine's load state, as the player binding mirrors it into the store. */
export function useSynthLoad(store: SynthLoadStore): PlaybackLoadState {
  return store(s => s.synthLoad);
}

export function SynthLoadIndicator({ store }: { store: SynthLoadStore }) {
  const t = useT();
  const load = useSynthLoad(store);

  if (load.status === 'idle' || load.status === 'ready') return null;

  if (load.status === 'failed') {
    return (
      <Region
        role={IS_WEB ? 'status' : 'alert'}
        className={
          IS_WEB
            ? 'flex flex-row items-center gap-1.5 whitespace-nowrap text-xs text-destructive'
            : 'shrink'
        }
      >
        {IS_WEB ? <ToneIcon name='warning' size={14} /> : null}
        <Text
          as='span'
          className={
            IS_WEB ? 'text-xs text-destructive' : 'text-destructive text-sm'
          }
          {...(IS_WEB ? {} : { numberOfLines: 1 })}
        >
          {t('transport.loadFailed')}
        </Text>
      </Region>
    );
  }

  // Whole, and only while downloading: the synth digesting the font reports
  // no fraction, and a percentage through that half would claim progress the
  // engine has not made.
  const percent = synthLoadPercent(load);
  const label =
    percent === null
      ? t('transport.preparingUnknown')
      : t('transport.preparing', { percent });

  if (IS_WEB) {
    return (
      <Region
        role='status'
        aria-live='polite'
        className='flex flex-row items-center gap-2 whitespace-nowrap text-xs text-muted-foreground'
      >
        <Text as='span' className='text-xs text-muted-foreground'>
          {label}
        </Text>
        {/*
          Determinate while downloading; the synth digesting the font reports
          nothing, so that half is a moving bar rather than a false
          percentage.
        */}
        <Region
          role='progressbar'
          aria-label={t('transport.preparingUnknown')}
          {...(percent === null
            ? {}
            : {
                'aria-valuenow': percent,
                'aria-valuemin': 0,
                'aria-valuemax': 100,
              })}
          className='h-1 w-16 overflow-hidden rounded-full bg-border'
        >
          <Region
            className={
              percent === null
                ? 'h-full w-1/3 animate-pulse rounded-full bg-muted-foreground'
                : 'h-full rounded-full bg-muted-foreground transition-[width] duration-200'
            }
            {...(percent === null ? {} : { style: { width: `${percent}%` } })}
          />
        </Region>
      </Region>
    );
  }

  return (
    <Region
      role='progressbar'
      aria-label={label}
      className='shrink flex-row items-center gap-2'
    >
      <Text className='text-muted-foreground shrink text-sm' numberOfLines={1}>
        {label}
      </Text>
      {/*
        Determinate only on a touch screen: a bar moving on its own through
        the half that reports nothing would claim progress the engine has not
        made, so that half is the words alone.
      */}
      {percent === null ? null : (
        <Region className='bg-border h-1 w-12 overflow-hidden rounded-full'>
          <Region
            className='bg-muted-foreground h-full rounded-full'
            style={{ width: `${percent}%` }}
          />
        </Region>
      )}
    </Region>
  );
}
