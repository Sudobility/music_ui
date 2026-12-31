/**
 * Hearing two bars of a groove before asking for it, through the host's
 * audio (`setMusicServices({ startGrooveAudition })`). Throws when the host
 * registered none: there is nothing to play it on.
 */
import { musicServices, type StartGrooveAudition } from '../services';

export type {
  GrooveAudition,
  GrooveAuditionOptions,
  StartGrooveAudition,
} from '../services';

export const startGrooveAudition: StartGrooveAudition = (groove, options) => {
  const start = musicServices().startGrooveAudition;
  if (!start) throw new Error('No audio to audition a groove on');
  return start(groove, options);
};
