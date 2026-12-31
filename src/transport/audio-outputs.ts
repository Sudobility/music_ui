/**
 * The audio outputs service, asked of the host (`setMusicServices({
 * audioOutputs })`). Without one, routing is unsupported and the control
 * (`AudioOutputSelect`) draws nothing.
 */
import { musicServices, type AudioOutputs } from '../services';

export type { AudioOutputDevice, AudioOutputs } from '../services';

export const audioOutputs: AudioOutputs = {
  supported: () => musicServices().audioOutputs?.supported() ?? false,
  list: async () => (await musicServices().audioOutputs?.list()) ?? [],
  selected: () => musicServices().audioOutputs?.selected() ?? '',
  select: async id => {
    const outputs = musicServices().audioOutputs;
    if (!outputs) throw new Error('no audio output');
    await outputs.select(id);
  },
  canChoose: () => musicServices().audioOutputs?.canChoose() ?? false,
  choose: async () => (await musicServices().audioOutputs?.choose()) ?? null,
  onDevicesChange: listener =>
    musicServices().audioOutputs?.onDevicesChange(listener) ??
    (() => undefined),
  reportFailure: (title, message) =>
    musicServices().audioOutputs?.reportFailure(title, message),
};
