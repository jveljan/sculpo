// The montage: turns "until the lemon arrives" into seconds, so every shot knows when it starts and ends.
import { complain, inside } from '../base/read.js';

/**
 * @param {import('./language.js').Film} film checked
 * @param {{cameras: string[], events: Record<string, number>, length: number}} scene names of the cameras in their order, and what the motion module gives
 * @returns {import('../contract.js').FilmData}
 */
export function compileFilm({ shots, filter, fadeIn, fadeOut }, { cameras, events, length }) {
  const known = shots.map(({ until, lasts, place }) => {
    if (!until) return { end: null, lasts };
    if (until.event && !(until.event in events)) {
      complain(inside(place, '.until'), `${JSON.stringify(until.event)} never happens (what happens: ${Object.keys(events).slice(0, 40).join(', ') || 'nothing'})`);
      return { end: null, lasts };
    }
    return { end: (until.event ? events[until.event] : 0) + until.after, lasts };
  });
  /** @type {import('../contract.js').Shot[]} */
  const made = [];
  let from = 0;
  shots.forEach((shot, index) => {
    const open = known.slice(index);
    const stop = open.findIndex(({ end }) => end !== null);
    const last = index === shots.length - 1;
    const free = open.slice(0, stop < 0 ? open.length : stop); // these share the time until the next known end
    const until = stop < 0 ? length : Math.min(length, open[stop].end ?? length);
    const taken = free.reduce((sum, { lasts }) => sum + lasts, 0);
    const share = Math.max(0.3, (until - from - taken) / Math.max(1, free.filter(({ lasts }) => !lasts).length));
    const own = known[index];
    const end = last ? length : Math.min(length, Math.max(from, own.end ?? from + (own.lasts || share)));
    if (end > from) made.push({ camera: Math.max(0, cameras.indexOf(shot.camera)), from, to: end, enter: made.length ? shot.enter : 'cut', enterFor: Math.min(shot.enterFor, end - from), move: shot.move });
    from = Math.max(from, end);
  });
  return { shots: made, filter, length, fadeIn, fadeOut };
}
