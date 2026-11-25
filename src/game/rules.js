import RULES from '../data/rules.json' with { type: 'json' };

// Tuning numbers (needs, plants, weather, creatures): src/data/rules.json (edit them there).
// Each is { value, note }; the modules that use one read it once, as a constant: rule(group, name).

/** Rule `name` of `group` in rules.json: its value (a missing one is a mistake, so it throws). */
export function rule(group, name) {
  const r = RULES[group]?.[name];
  if (r?.value == null) throw new Error(`rules.json: no ${group}.${name}`);
  return r.value;
}
