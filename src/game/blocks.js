import DATA from '../data/blocks.json' with { type: 'json' };

// Block types and their properties: the table is src/data/blocks.json (edit it there); this
// module loads it, checks it, turns its block keys into ids, and gives the lookups below.
//
// blocks.json `blockTypes` has one entry per block type (BLOCK_TYPES). Properties:
//   key             constant name: BLOCK[key] is the id (BLOCK.STONE, …)
//   id              save-file id; never change it (older saves would stop loading). The
//                   first types kept their original colour names; newer ones use plain ids
//   name            display name (tool label, debug panel); lowercased, the BLOCK_STYLE name
//   color           base colour (instance colour, tool icon, Solid materials mode)
//   shader          its style's look tuned (geometry.js SHADER_TUNING; tools/shaders.html → Shader →
//                   Apply writes it): { patternScale, patternShift, roughness, metalness,
//                   reflections, bumpiness, glow }, each left out as written in the GLSL
//   color2          its shader's second colour, for the styles that have one (Moss's soil, Berry's
//                   seeds, Buzzy's stripes, Slither's splotches, Squirmy's marbling, Leaves' gaps,
//                   Glop's veins, Slop's brown, an empty Egg's spots: geometry.js COLOR2)
//   style           surface shader number (the per-instance blockStyle.x in the block
//                   shader; each shader branch in geometry.js is keyed on it). Unique; 0 is
//                   the plain, flat-colour style
//   opacity         1 = solid; below 1 = see-through: drawn by the translucent pass, casts no
//                   ambient occlusion, and this is its alpha in Solid materials mode
//   hidden          true: never drawn (Void)
//   shadeFlat       true: always drawn with flat faces. With Options → Rendering: Smooth, its clusters are
//                   merged but keep their sharp edges and flat face normals instead of being
//                   rounded off and smooth-shaded (Crystal: a faceted gem)
//   sinkable        true: a cluster of it that touches no block it can walk on sinks through
//                   Water: each turn it swaps places with the Water right beneath it (toward
//                   the origin), if every cell beneath it is Water (sim.js stepSink)
//   note            free text for designers (unused by the game)
//   eatSound        the sound effect (sounds.json) eating it plays (left out: 'eat')
//   digestsTo       key of the block it comes out as when a creature excretes it (left out: an
//                   eaten creature comes out as Glop, the rest as eaten; the eater's own
//                   `excretes` wins: world.js excretedType)
//   solid           true: a solid block (Stone, Dirt, Wood, …): a tree's 'clear' growth stays
//                   away from it, and so do world-generation 'tree' growth steps (sim.js SOLID_TYPES)
//   mush            true: soft waste (Glop, Slop, Plop). On random turns (sim.js MUSH_FLOW_CHANCE)
//                   each block of it flows like Water: down into an empty neighbouring cell
//                   closer to the origin (sim.js stepMush)
// Creatures also have:
//   creature        true
//   body            'single' (one block: Crawly, Buzzy) or 'chain' (segments: Squirmy, Slither)
//   fly             true: it flies (like the Flight buff): any empty cell is a floor, never falls
//   flightTurns     a flyer's endurance: it can stay in the air this many turns in a row, then
//                   it can't fly and falls; touching ground again recovers it (sim.js stepFlight;
//                   left out: no limit)
//   selfAvoidance   chain creatures: true = its head never steps next to its own body (Slither);
//                   false / left out = it may curl up alongside itself (Squirmy)
//   wings           true: two translucent wings on its sides that flap every turn
//   growsOnBerry    true: eating a Berry grows it a body segment (Glowy; a Buzzy doesn't)
//   legs            true: six black legs on its floor side that step every turn
//   fangs           true: two ivory fangs, downward cones under the front of its head
//   diet            keys of the block types it can consume (World.consume); CREATURE_DIET and
//                   blockProps(type).diet give them as ids
//   priorityDiet    keys of the foods it goes for on its own when it sees one (and eats once
//                   next to it), if the player hasn't given it orders; buffs can add more
//                   (see priorityDietOf). Only foods it can eat right now count
//   walkableBlocks  keys of the block types it can walk along: it can only stand in a cell
//                   touching one of them (as ids, like diet, once the table is built)
//   sightRadius     how far it sees, in blocks (1 block = 2 cm); it clears Fog within it
//   behaviorList    the behaviors it can have (from BEHAVIOR)
//   defaultBehavior the behavior it starts with
//   eyeScale        eye size relative to a block
//   moveSound       the sound effect (sounds.json) it makes moving under its own power
//   excretes        { foodKey: blockKey }: that food comes out as that block when it excretes it
//                   (World.excrete; otherwise as the food's digestsTo: world.js excretedType)
//   needs           its HP, bite and appetite (needs.js): `hp` per block, `bite` (HP its bite
//                   takes from prey), `hunger` / `thirst`: { every: [min, max] turns between
//                   pangs, loss: Sate / Quench each pang takes from every block }
//   eatBuffs        { foodKey: { buff, turns, charges } }: eating that food gives it that buff
//                   (BUFF_TYPES), lasting `turns` turns (null: no time limit) and/or `charges`
//                   uses (see below; null or left out: no limit)
//
// Any block can carry buffs: `b.buffs = [{ type, turns, charges }]`. `turns` counts down each
// turn (null: permanent); `charges` counts down each time the creature eats a block from the
// buff's own priorityDiet (null: unlimited). The buff expires when either reaches 0.

/** Everything a creature can be doing on its turn (stored on the block as `behavior`, saved with it; blocks.json lists them by value). */
export const BEHAVIOR = Object.freeze({
  WANDER: 'wander', // random steps along the surfaces it walks on
  WAIT: 'wait', // stays where it is (e.g. while selected)
  WALK: 'walk', // heads for `walkTarget` (set with the Select tool) by the shortest path
  TRAPPED: 'trapped', // walled in on all sides: tries to eat its way out (its Breath runs down: needs.js)
  BURROW: 'burrow', // every 30–60 Wander turns, for 3–6 turns: excrete, eat, go down, over and over (sim.js burrow)
  MATE: 'mate', // with a partner of its kind (Mate, while Fertile): they clamber over each other for MATE_TURNS turns, then the one that started it carries an Egg (sim.js mateTurn)
});

/** Mating lasts this many turns (BEHAVIOR.MATE; blocks.json matingTurns). */
export const MATE_TURNS = DATA.matingTurns;

/** The block types, from blocks.json (copied: the lists of keys below become ids). */
export const BLOCK_TYPES = structuredClone(DATA.blockTypes);

/**
 * Block type ids by key (BLOCK.STONE === 'gray', …), built from BLOCK_TYPES. Always refer
 * to block types through these constants.
 */
export const BLOCK = Object.freeze(Object.fromEntries(BLOCK_TYPES.map((t) => [t.key, t.id])));

// diets and walkable blocks are written as keys (the table can't refer to BLOCK while BLOCK
// is built from it); turn them into ids
const idOf = (key, where) => {
  if (!BLOCK[key]) throw new Error(`blocks.json: ${where} has unknown block key ${key}`);
  return BLOCK[key];
};
const BEHAVIORS = new Set(Object.values(BEHAVIOR));
for (const t of BLOCK_TYPES) {
  for (const field of ['diet', 'priorityDiet', 'walkableBlocks']) if (t[field]) t[field] = t[field].map((k) => idOf(k, `${t.name}.${field}`));
  if (t.digestsTo) t.digestsTo = idOf(t.digestsTo, `${t.name}.digestsTo`);
  for (const b of [...(t.behaviorList ?? []), ...(t.defaultBehavior ? [t.defaultBehavior] : [])]) {
    if (!BEHAVIORS.has(b)) throw new Error(`blocks.json: ${t.name} has unknown behavior ${b}`);
  }
}

/**
 * Buffs (blocks.json `buffTypes`): effects a block carries (`b.buffs = [{ type, turns, charges }]`): `turns` counted
 * down each turn by World.tickBuffs (null: permanent), `charges` by World.useBuffCharges
 * each time it eats one of the buff's priorityDiet foods (null: unlimited). Properties:
 *   name   display name (debug panel)
 *   diet   extra block types a creature can eat while it has the buff
 *   priorityDiet  extra foods it goes for on its own when it sees one (see priorityDietOf)
 *   color  while it has the buff, glowing ripples in this colour pulse over a creature's
 *          shell (it keeps its own colour underneath)
 *   fly    it can stand in / move through any empty cell (no floor needed), and doesn't fall
 */
export const BUFF_TYPES = Object.freeze(Object.fromEntries(Object.entries(structuredClone(DATA.buffTypes)).map(([k, buff]) => {
  for (const field of ['diet', 'priorityDiet']) if (buff[field]) buff[field] = buff[field].map((key) => idOf(key, `buffTypes.${k}.${field}`));
  return [k, buff];
})));

/** The buffs with a colour, in order: a creature's tint flag (blockStyle.z) is its first coloured buff's place here + 1 (World._refreshLook; the shader's BUFF_GLOW_n). */
export const TINT_BUFFS = Object.keys(BUFF_TYPES).filter((k) => BUFF_TYPES[k].color);

/** The creature types, in order: an Egg's spot colour flag (blockStyle.z) is its creature's place here + 1 (World._refreshLook; the shader's EGG_SPOTS). */
export const EGG_SPOT_TYPES = BLOCK_TYPES.filter((t) => t.creature).map((t) => t.id);

// excretes is written with keys too: turn it into ids
for (const t of BLOCK_TYPES) {
  if (!t.excretes) continue;
  t.excretes = Object.fromEntries(Object.entries(t.excretes).map(([k, v]) => {
    if (!BLOCK[k] || !BLOCK[v]) throw new Error(`BLOCK_TYPES: ${t.name}.excretes has unknown key ${BLOCK[k] ? v : k}`);
    return [BLOCK[k], BLOCK[v]];
  }));
}

// eatBuffs are written with food keys too; check they name real foods and buffs
for (const t of BLOCK_TYPES) {
  if (!t.eatBuffs) continue;
  t.eatBuffs = Object.fromEntries(Object.entries(t.eatBuffs).map(([k, v]) => {
    if (!BLOCK[k]) throw new Error(`BLOCK_TYPES: ${t.name}.eatBuffs has unknown food key ${k}`);
    if (!BUFF_TYPES[v.buff]) throw new Error(`BLOCK_TYPES: ${t.name}.eatBuffs has unknown buff ${v.buff}`);
    return [BLOCK[k], v];
  }));
}

/**
 * Shader style numbers by lowercased name (BLOCK_STYLE.fog === 9, …), built from
 * BLOCK_TYPES, plus `plain` (0) for flat colour.
 */
export const BLOCK_STYLE = Object.freeze({ plain: 0, ...Object.fromEntries(BLOCK_TYPES.map((t) => [t.name.toLowerCase(), t.style])) });

// catch table mistakes early: keys, ids and style numbers must each be unique
for (const field of ['key', 'id', 'style']) {
  const seen = new Set([field === 'style' ? 0 : undefined]);
  for (const t of BLOCK_TYPES) {
    if (seen.has(t[field])) throw new Error(`BLOCK_TYPES: duplicate ${field} ${t[field]} (${t.name})`);
    seen.add(t[field]);
  }
}

/** Block type id -> its entry in BLOCK_TYPES. */
export const BLOCK_PROPS = Object.freeze(Object.fromEntries(BLOCK_TYPES.map((t) => [t.id, t])));

const UNKNOWN = Object.freeze({ key: null, id: null, name: '?', color: '#ffffff', style: BLOCK_STYLE.plain, opacity: 1 });
/** Properties of block type `type` (a harmless default for unknown types). */
export const blockProps = (type) => BLOCK_PROPS[type] ?? UNKNOWN;

export const isCreature = (type) => !!BLOCK_PROPS[type]?.creature;
/** See-through (opacity below 1): drawn by the translucent pass, casts no ambient occlusion. */
export const isTranslucent = (type) => blockProps(type).opacity < 1;
/** A one-block creature (Crawly, Buzzy), as opposed to a chain like a Squirmy. */
export const isSingleCreature = (type) => BLOCK_PROPS[type]?.body === 'single';
/** Whether `type` is a creature made of a chain of segments (Squirmy, Slither): the head leads, the rest follow. */
export const isChainCreature = (type) => BLOCK_PROPS[type]?.body === 'chain';
/** Whether `block` flies: its type does (Buzzy), or it has a buff that does (Flight). */
export const canFly = (block) => !!block && ((!!BLOCK_PROPS[block.type]?.fly && flightLeft(block) > 0) || hasBuffFlag(block, 'fly'));
/** How many more turns flyer `block` can stay in the air (its head's count: sim.js stepFlight); Infinity without a limit. */
export const flightLeft = (block) => {
  const head = block.segmentOf ?? block;
  return head.flight ?? BLOCK_PROPS[head.type]?.flightTurns ?? Infinity;
};
/** A buff's name and what's left of it, e.g. "Rockbiter (permanent, 3 charges)". */
export const describeBuff = (x) => {
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const parts = [x.turns == null ? 'permanent' : plural(x.turns, 'turn')];
  if (x.charges != null) parts.push(plural(x.charges, 'charge'));
  return `${BUFF_TYPES[x.type]?.name ?? x.type} (${parts.join(', ')})`;
};
/** Whether `block` has a buff with property `flag` set (e.g. 'fly'). */
export const hasBuffFlag = (block, flag) => !!block?.buffs?.some((x) => BUFF_TYPES[x.type]?.[flag]);
/**
 * The foods creature block `creature` goes for on its own when it sees one: its type's priorityDiet
 * plus its buffs' (e.g. Rockbiter adds Crystal), without repeats.
 */
export const priorityDietOf = (creature) => [
  ...new Set([...(BLOCK_PROPS[creature.type]?.priorityDiet ?? []), ...(creature.buffs ?? []).flatMap((buff) => BUFF_TYPES[buff.type]?.priorityDiet ?? [])]),
];
/** Whether creature block `creature` can eat a block of type `foodType`: its type's diet, or one of its buffs'. */
export const canEat = (creature, foodType) =>
  !!BLOCK_PROPS[creature.type]?.diet?.includes(foodType) || !!creature.buffs?.some((buff) => BUFF_TYPES[buff.type]?.diet?.includes(foodType));
/** Whether a creature of type `creatureType` can walk along a block of type `blockType`. */
export const canWalkOn = (creatureType, blockType) => !!BLOCK_PROPS[creatureType]?.walkableBlocks?.includes(blockType);
/** Whether a creature of `type` can have behavior `behavior`. */
export const canBehave = (type, behavior) => !!BLOCK_PROPS[type]?.behaviorList?.includes(behavior);

// Views of the table, for code that wants a plain lookup.
export const BLOCK_COLORS = Object.freeze(Object.fromEntries(BLOCK_TYPES.map((t) => [t.id, t.color])));
export const CREATURE_TYPES = new Set(BLOCK_TYPES.filter((t) => t.creature).map((t) => t.id));
export const CREATURE_DIET = Object.freeze(Object.fromEntries(BLOCK_TYPES.filter((t) => t.diet).map((t) => [t.id, t.diet])));
