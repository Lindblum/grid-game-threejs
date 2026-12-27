// Which gamepad works the game, with more than one connected (an Xbox pad plugged in and a DualShock 4 over
// Bluetooth, say): the one last used, as in earth-threejs's gamepad.js; until one is, the first (standard mapping
// preferred). Here the press that takes over counts as a press, too.

const TILT = 0.5; // a stick pushed this far is in use
const isDown = (b) => b.pressed || b.value > 0.5;

/** A reader of the pads, called once a frame: remembers which was last used, and what each held the frame before. */
export function createPadPicker() {
  let active = null; // the pad last used: its index
  let before = new Map(); // index → { pressed, tilted }, last frame's

  /** `pads`: the connected ones. Returns { pad, pressed, prev } (its buttons, now and the frame before), or null. */
  return (pads) => {
    const now = new Map(pads.map((p) => [p.index, { pressed: p.buttons.map(isDown), tilted: p.axes.map((v) => Math.abs(v) > TILT) }]));
    // Just pressed or tilted, not merely held: some pads' axes rest at an end (so a new pad's don't count)
    const fresh = (i) => {
      const is = now.get(i), was = before.get(i);
      return is.pressed.some((d, b) => d && !was?.pressed[b]) || (!!was && is.tilted.some((d, a) => d && !was.tilted[a]));
    };
    // Not while the active one has a button down, or is just letting go of it: that press is seen through first (and
    // one pad listed twice, as DS4Windows and Steam can, isn't read twice)
    const busy = [now, before].some((m) => m.get(active)?.pressed.some(Boolean)) && now.has(active);
    if (!busy) {
      const used = now.has(active) && fresh(active) ? null : pads.find((p) => p.index !== active && fresh(p.index));
      if (used) active = used.index;
    }
    const pad = pads.find((p) => p.index === active) ?? pads.find((p) => p.mapping === 'standard') ?? pads[0] ?? null;
    active = pad?.index ?? null;
    const prev = before.get(active)?.pressed ?? [];
    before = now;
    return pad && { pad, pressed: now.get(active).pressed, prev };
  };
}
