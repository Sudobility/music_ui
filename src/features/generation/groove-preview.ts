import { groovePreviewSchedule } from '@sudobility/music_lib';
import type { GroovePreview } from '@sudobility/music_lib';

export async function playGroovePreview(context: AudioContext, groove: GroovePreview, bpm: number) {
  if (context.state === 'suspended') await context.resume();
  const { hits, durationMs } = groovePreviewSchedule(groove, bpm);
  const time = context.currentTime + 0.04;
  const noise = context.createBuffer(1, Math.ceil(context.sampleRate / 5), context.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  for (const { midi, atMs } of hits) {
    const at = time + atMs / 1000;
    const gain = context.createGain();
    gain.connect(context.destination);
    const kick = midi === 36;
    const snare = midi === 38;
    gain.gain.setValueAtTime(kick ? 0.16 : snare ? 0.1 : 0.045, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.12);
    if (kick) {
      const tone = context.createOscillator();
      tone.frequency.setValueAtTime(110, at);
      tone.frequency.exponentialRampToValueAtTime(48, at + 0.09);
      tone.connect(gain);
      tone.start(at);
      tone.stop(at + 0.13);
    } else {
      const sound = context.createBufferSource();
      sound.buffer = noise;
      const filter = context.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = snare ? 900 : 5200;
      sound.connect(filter).connect(gain);
      sound.start(at);
      sound.stop(at + 0.13);
    }
  }
  return Math.ceil(durationMs + 200);
}
