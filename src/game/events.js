import DATA from '../data/events.json' with { type: 'json' };
import { BUFF_TYPES, blockProps, describeBuff } from './blocks.js';
import { SOUND_EFFECTS } from './audio.js';
import { PULSE_COLORS } from './painPulses.js';
import { TRANSFORMS } from './transforms.js';

// World events' reactions: src/data/events.json (edit it there; its `_fields` says what each
// field does). The engine plays them (Engine._react); this module loads and checks the table.

/** Event name -> its reaction ({ at, sound, soundGap, pulse, pulseBelow, log, words }). */
export const EVENT_REACTIONS = DATA.events;

/** A block, or a block type, as its type. */
const typeOf = (v) => (v && typeof v === 'object' ? v.type : v);

/**
 * Fills template `text`'s {path} and {path|filter} slots: `path(p)` looks a value up in the
 * event; filters: name (a block or block type's name), buff (a buff type's name), describeBuff
 * (a buff and what's left of it), a key of `words` (that value's word, or its 'default'; a word
 * may hold slots of its own), else that property of the value's block type (blocks.json).
 */
export function fillTemplate(text, path, words) {
  if (typeof text !== 'string' || !text.includes('{')) return text;
  return text.replace(/\{([^}|]*)(?:\|([^}]+))?\}/g, (_, p, filter) => {
    const v = path(p);
    if (!filter) return v ?? '';
    if (filter === 'name') return blockProps(typeOf(v)).name;
    if (filter === 'buff') return BUFF_TYPES[v]?.name ?? v;
    if (filter === 'describeBuff') return describeBuff(v);
    if (words?.[filter]) return fillTemplate(words[filter][String(v)] ?? words[filter].default ?? '', path, words);
    return blockProps(typeOf(v))[filter] ?? '';
  });
}

// catch table mistakes early: sounds and pulses must exist (templated ones are checked as they play)
for (const [name, r] of Object.entries(EVENT_REACTIONS)) {
  const sounds = typeof r.sound === 'object' ? Object.entries(r.sound).filter(([k]) => k !== 'by').map(([, v]) => v) : [r.sound];
  for (const s of sounds) if (s && !s.includes('{') && !SOUND_EFFECTS[s]) throw new Error(`events.json: ${name} has unknown sound ${s}`);
  if (r.pulse && !r.pulse.includes('{') && !PULSE_COLORS[r.pulse]) throw new Error(`events.json: ${name} has unknown pulse ${r.pulse}`);
}

// …and transforms.json's sounds
for (const [where, s] of [...TRANSFORMS.soak.map((r, i) => [`soak[${i}].sound`, r.sound]), ['trees.drinkSound', TRANSFORMS.trees.drinkSound]]) {
  if (s && !SOUND_EFFECTS[s]) throw new Error(`transforms.json: ${where} is an unknown sound ${s}`);
}
