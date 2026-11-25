import DATA from '../data/transforms.json' with { type: 'json' };
import { BLOCK } from './blocks.js';

// How blocks turn into other blocks: src/data/transforms.json (edit it there; its `_fields`
// says what each part does). This module loads it, checks it and turns its block keys into ids
// (sim.js and World use TRANSFORMS; scripts/ecology.mjs draws it).

const id = (key, where) => {
  if (!BLOCK[key]) throw new Error(`transforms.json: ${where} has unknown block key ${key}`);
  return BLOCK[key];
};
const num = (v, where) => {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`transforms.json: ${where} must be a number`);
  return v;
};
const PLACES = ['clear', 'beside'];

const trees = DATA.trees;

/** transforms.json, with block ids in place of keys. */
export const TRANSFORMS = Object.freeze({
  soak: DATA.soak.map((s, i) => ({ ...s, block: id(s.block, `soak[${i}].block`), soaks: id(s.soaks, `soak[${i}].soaks`), becomes: id(s.becomes, `soak[${i}].becomes`), chance: num(s.chance ?? 1, `soak[${i}].chance`) })),
  trees: {
    ...trees,
    block: id(trees.block, 'trees.block'),
    drinks: id(trees.drinks, 'trees.drinks'),
    drinkQuench: num(trees.drinkQuench, 'trees.drinkQuench'),
    thirstyBelow: num(trees.thirstyBelow, 'trees.thirstyBelow'),
    thirst: { pangChance: num(trees.thirst.pangChance, 'trees.thirst.pangChance'), loss: num(trees.thirst.loss, 'trees.thirst.loss') },
    wither: { blocks: trees.wither.blocks.map((k) => id(k, 'trees.wither.blocks')), into: id(trees.wither.into, 'trees.wither.into') },
    grows: trees.grows.map((g, i) => {
      if (!PLACES.includes(g.place)) throw new Error(`transforms.json: trees.grows[${i}].place must be one of ${PLACES.join(', ')}`);
      return { ...g, block: id(g.block, `trees.grows[${i}].block`) };
    }),
  },
  drips: DATA.drips.map((d, i) => ({ ...d, block: id(d.block, `drips[${i}].block`), drops: id(d.drops, `drips[${i}].drops`), every: num(d.every, `drips[${i}].every`), chance: num(d.chance, `drips[${i}].chance`) })),
  spawns: Object.fromEntries(Object.entries(DATA.spawns).map(([k, s]) => [k, { ...s, block: id(s.block, `spawns.${k}.block`), every: num(s.every, `spawns.${k}.every`), radiusCm: num(s.radiusCm, `spawns.${k}.radiusCm`) }])),
  hatch: { ...DATA.hatch, block: id(DATA.hatch.block, 'hatch.block'), turns: num(DATA.hatch.turns, 'hatch.turns') },
  death: { ...DATA.death, becomes: id(DATA.death.becomes, 'death.becomes') },
});
