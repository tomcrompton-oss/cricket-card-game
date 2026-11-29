// Registry of available rulesets. Add a new ruleset file and list it here
// for it to appear in the game's setup screen and in the simulator.
// The first one is the default.

import bowlersAndShots from './bowlers-and-shots.js';
import matchup from './matchup.js';
import highCard from './high-card.js';

export const RULESETS = [bowlersAndShots, matchup, highCard];

export function getRuleset(id) {
  return RULESETS.find((r) => r.id === id) || null;
}
