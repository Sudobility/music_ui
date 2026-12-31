/**
 * Which audio output the synth plays through.
 *
 * One control over the platform's outputs service (`musicServices().audioOutputs`):
 * the browser's devices and `setSinkId` on the web, the desktop synths'
 * CoreAudio / WASAPI outputs on React Native. It renders nothing where the
 * synth cannot be routed (a browser without `setSinkId`, a phone), and a host
 * that gives the control a labelled *row* (the compact transport's "more"
 * sheet) asks `audioOutputSelectable()` first, or every phone gets a row
 * labelled "Audio output" with nothing in it.
 *
 * The menu is the bar's `ToolbarSelect`, opening upward from the bottom bar.
 * The list is read as the menu opens, and again when the browser reports a
 * device change.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { IS_WEB, ToolbarSelect } from '../controls';
import type { ToolbarOption } from '../controls';
import { useT } from '../host';
import { ToneIcon } from '../icons/ToneIcon';
import { audioOutputs } from '../transport/audio-outputs';
import type { AudioOutputDevice } from '../transport/audio-outputs';

/** The entry that opens the platform's own chooser, where it has one. */
const CHOOSE_DEVICE = '__choose_audio_output__';

/** Whether this platform's synth can be routed to a chosen output at all. */
export function audioOutputSelectable(): boolean {
  return audioOutputs.supported();
}

export function AudioOutputSelect() {
  const t = useT();
  const [devices, setDevices] = useState<AudioOutputDevice[]>([]);
  const [selected, setSelected] = useState(() => audioOutputs.selected());
  const [failed, setFailed] = useState(false);
  const supported = audioOutputs.supported();

  const refresh = useCallback(async () => {
    setDevices(await audioOutputs.list());
  }, []);

  // The web lists at once and follows the browser's device changes; React
  // Native reads the list when the menu opens.
  useEffect(() => {
    if (!supported || !IS_WEB) return;
    void refresh();
    return audioOutputs.onDevicesChange(() => void refresh());
  }, [refresh, supported]);

  const options = useMemo<ToolbarOption[]>(() => {
    let unnamed = 0;
    const listed = devices.map(device => {
      if (!device.isDefault) unnamed += 1;
      return {
        value: device.id,
        label: device.isDefault
          ? t('transport.systemDefault')
          : device.name || t('transport.outputNumber', { number: unnamed }),
      };
    });
    return audioOutputs.canChoose()
      ? [
          ...listed,
          { value: CHOOSE_DEVICE, label: t('transport.chooseOutput') },
        ]
      : listed;
  }, [devices, t]);

  if (!supported) return null;

  const fail = (): void => {
    setFailed(true);
    audioOutputs.reportFailure(
      t('transport.audioOutput'),
      t('transport.outputUnavailable')
    );
  };

  const select = async (value: string): Promise<void> => {
    try {
      let id = value;
      if (value === CHOOSE_DEVICE) {
        const chosen = await audioOutputs.choose();
        if (chosen === null) return;
        id = chosen;
      }
      // The output already in use: nothing to route.
      if (!IS_WEB && id === audioOutputs.selected()) return;
      await audioOutputs.select(id);
      setSelected(id);
      setFailed(false);
      if (IS_WEB) void refresh();
    } catch {
      fail();
    }
  };

  return (
    <ToolbarSelect
      label={t('transport.audioOutput')}
      // The web trigger's tooltip is where a failure is said; React Native
      // raises an alert.
      {...(IS_WEB && failed ? { hint: t('transport.outputUnavailable') } : {})}
      options={options}
      value={selected}
      onChange={value => void select(value)}
      onOpen={async () => {
        await refresh();
        if (!IS_WEB) setSelected(audioOutputs.selected());
      }}
      onError={fail}
      side='top'
      presentation='popup'
      {...(IS_WEB ? { className: 'h-9 w-11 px-2' } : {})}
    >
      <ToneIcon name='speaker' />
    </ToolbarSelect>
  );
}
