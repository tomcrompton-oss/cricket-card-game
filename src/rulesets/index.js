// Registry of available rulesets. Add a new ruleset file and list it here
// for it to appear in the game's setup screen and in the simulator.
// The first one is the default.

import basic from './basic.js';
import squads from './squads.js';
import fourShots from './four-shots.js';
import matchup from './matchup.js';
import highCard from './high-card.js';

export const RULESETS = [fourShots, basic, squads, matchup, highCard];

export function getRuleset(id) {
  return RULESETS.find((r) => r.id === id) || null;
}
