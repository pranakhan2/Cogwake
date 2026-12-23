// Every one-shot sound the game can play, with the bus it plays on, how many
// may sound at once, how soon it may repeat, and one line on what it imitates.
// The limits keep a busy railway a pleasant hum: twenty carts thudding at
// once play as two or three thuds, not twenty.

import { airshipHorn, gasValve, propellerBeat } from './recipes/airshipRecipes';
import { cartCreak, cartThud } from './recipes/cartRecipes';
import { buildingDone, goalFanfare, roadLaid, trackLaid, trackWakes, worksDone } from './recipes/celebrationRecipes';
import * as interfaceRecipes from './recipes/interfaceRecipes';
import { birdSong, shipBell, shipCreak, shipHorn } from './recipes/shipAndNatureRecipes';
import { couplingClunk, trainBrakeHiss, trainChuff, trainClatter, trainWhistle } from './recipes/trainRecipes';
import { axeChop, chiselTap, hammerStrike, mineCartRoll, pickStrike, sawStroke, scytheSwish, smelterPour } from './recipes/workRecipes';
import { brassPour, brassTap, clockChime, clockTick } from './recipes/brassRecipes';
import { brickClink, kilnRoar } from './recipes/brickworksRecipes';
import { bucketWheel, claySlap } from './recipes/clayPitRecipes';
import { beamEngine, copperRing } from './recipes/copperMineRecipes';
import { basketWheel, crystalTap } from './recipes/crystalMineRecipes';
import { coalTumble, windingEngine } from './recipes/coalMineRecipes';
import { converterBlow, steamHammer } from './recipes/steelworksRecipes';
import { netSplash, winchRatchet } from './recipes/fisheryRecipes';
import type { SoundRecipe } from './synthesis/soundRecipe';

/** The three mixing buses; each has its own volume (see AudioGraph). */
export type BusName = 'world' | 'interface' | 'ambience';

export interface SoundDefinition {
  readonly recipe: SoundRecipe;
  readonly bus: BusName;
  /** Most voices of this sound playing at once; more requests are dropped. */
  readonly maxVoices: number;
  /** Least time between two starts of this sound, in seconds. */
  readonly cooldownSeconds: number;
  readonly description: string;
}

function world(recipe: SoundRecipe, maxVoices: number, cooldownSeconds: number, description: string): SoundDefinition {
  return { recipe, bus: 'world', maxVoices, cooldownSeconds, description };
}

function interfaceSound(recipe: SoundRecipe, cooldownSeconds: number, description: string): SoundDefinition {
  return { recipe, bus: 'interface', maxVoices: 2, cooldownSeconds, description };
}

export const soundCatalogue = {
  trainChuff: world(trainChuff, 6, 0.04, 'A steam piston stroke: a soft puff of steam'),
  trainClatter: world(trainClatter, 3, 0.1, 'Wheels over a rail joint'),
  trainWhistle: world(trainWhistle, 1, 2.5, 'A three-pipe chime whistle, leaving a station'),
  trainBrakeHiss: world(trainBrakeHiss, 2, 1, 'Brakes on and steam let off, arriving'),
  couplingClunk: world(couplingClunk, 2, 0.6, 'Couplings taking up the slack while loading'),
  cartCreak: world(cartCreak, 3, 0.15, 'A wooden cart wheel creaking on its axle'),
  cartThud: world(cartThud, 2, 0.25, 'Goods set down on (or lifted off) a cart'),
  sawStroke: world(sawStroke, 3, 0.2, 'One stroke of a hand saw through timber'),
  axeChop: world(axeChop, 2, 0.3, 'An axe biting into a log'),
  pickStrike: world(pickStrike, 3, 0.2, 'An iron pick on stone'),
  chiselTap: world(chiselTap, 2, 0.25, 'A mallet tapping a chisel'),
  mineCartRoll: world(mineCartRoll, 1, 2, 'An ore cart rolling out of the mine'),
  smelterPour: world(smelterPour, 1, 3, 'Molten iron poured, sizzling'),
  scytheSwish: world(scytheSwish, 2, 0.4, 'A scythe swishing through grain'),
  winchRatchet: world(winchRatchet, 2, 1, 'A brass winch ratcheting a net up'),
  netSplash: world(netSplash, 2, 1, 'A full net breaking the surface and dripping'),
  windingEngine: world(windingEngine, 2, 1, 'A steam winding engine heaving the cage up'),
  coalTumble: world(coalTumble, 2, 1, 'Coal rattling down the screen into the hopper'),
  converterBlow: world(converterBlow, 1, 1, 'Air roaring through the steelworks converter, with sparks'),
  steamHammer: world(steamHammer, 2, 0.5, 'The steam hammer coming down on a hot billet'),
  bucketWheel: world(bucketWheel, 2, 1, 'A bucket wheel groaning round through wet clay'),
  claySlap: world(claySlap, 2, 0.4, 'A spadeful of wet clay slapped down'),
  beamEngine: world(beamEngine, 2, 1, 'A beam engine: a long sigh of steam, a clank and the pump rod going down'),
  copperRing: world(copperRing, 2, 0.4, 'A pick ringing on copper-bearing rock'),
  crystalTap: world(crystalTap, 2, 0.6, 'A small hammer on aether crystal, which sings back'),
  basketWheel: world(basketWheel, 1, 1.5, 'A geared wheel clicking the basket down on its cable'),
  kilnRoar: world(kilnRoar, 1, 1, 'A brick kiln drawing, with a crackle of coal'),
  brickClink: world(brickClink, 2, 0.5, 'Dry bricks clinked down one upon another'),
  brassPour: world(brassPour, 1, 1, 'Molten brass hissing into its moulds'),
  brassTap: world(brassTap, 2, 0.6, 'A small hammer tapping a brass cog to hear whether it rings true'),
  clockTick: world(clockTick, 1, 3, 'The town clock: four even ticks'),
  clockChime: world(clockChime, 1, 8, 'The town clock striking the quarter on its bell'),
  hammerStrike: world(hammerStrike, 4, 0.12, 'A mallet driving a peg into a beam'),
  buildingDone: world(buildingDone, 1, 1.2, 'A building finished: a rising brass flourish'),
  worksDone: world(worksDone, 1, 1, 'A stretch of track or road finished'),
  trackWakes: world(trackWakes, 1, 1.5, 'A line of track wakes into a loop: a rising peal of bells'),
  shipHorn: world(shipHorn, 1, 4, 'A low steam horn, leaving harbour'),
  shipBell: world(shipBell, 1, 3, "The ship's bell, arriving"),
  shipCreak: world(shipCreak, 1, 2.5, 'A wooden hull creaking in the swell'),
  propellerBeat: world(propellerBeat, 1, 1.2, "An airship's slow propellers beating the air"),
  gasValve: world(gasValve, 1, 3, 'Gas sighing out of the top of the envelope'),
  airshipHorn: world(airshipHorn, 1, 4, 'A small, polite horn, leaving the airship dock'),
  birdSong: { recipe: birdSong, bus: 'ambience', maxVoices: 2, cooldownSeconds: 2.5, description: 'A small songbird' },
  tap: interfaceSound(interfaceRecipes.tap, 0.05, 'A soft wooden tick under the finger'),
  panelOpen: interfaceSound(interfaceRecipes.panelOpen, 0.15, 'A panel sliding open'),
  panelClose: interfaceSound(interfaceRecipes.panelClose, 0.15, 'A panel sliding shut'),
  toolSelected: interfaceSound(interfaceRecipes.toolSelected, 0.15, 'A brass latch: a tool taken up'),
  buildPlaced: interfaceSound(interfaceRecipes.buildPlaced, 0.15, 'Something set down in place'),
  trackLaid: interfaceSound(trackLaid, 0.3, 'Sleepers thunking down, one per tile drawn'),
  roadLaid: interfaceSound(roadLaid, 0.3, 'Gravel crunching, one per tile drawn'),
  undo: interfaceSound(interfaceRecipes.undo, 0.2, 'A reverse whoosh: taken back'),
  refusal: interfaceSound(interfaceRecipes.refusal, 0.6, 'Two soft falling notes: not like that'),
  stopShort: interfaceSound(interfaceRecipes.stopShort, 0.8, 'A muted knock: the route stops short'),
  notEnough: interfaceSound(interfaceRecipes.notEnough, 0.6, 'Knocking on an empty crate'),
  goalFanfare: interfaceSound(goalFanfare, 2, 'A short brass fanfare: goal completed'),
  adviceChime: interfaceSound(interfaceRecipes.adviceChime, 3, 'A pocket watch ticks and chimes: new advice'),
  settlerArrives: interfaceSound(interfaceRecipes.settlerArrives, 2, 'A friendly rising pair: a settler arrives'),
  speedChange: interfaceSound(interfaceRecipes.speedChange, 0.1, 'Ratchet clicks, one per speed step'),
  pause: interfaceSound(interfaceRecipes.pause, 0.1, 'A clock winding down: paused'),
  resume: interfaceSound(interfaceRecipes.resume, 0.1, 'A clock winding up: running again'),
} as const satisfies Record<string, SoundDefinition>;

export type SoundName = keyof typeof soundCatalogue;

export const soundNames = Object.keys(soundCatalogue) as SoundName[];

export function definitionOf(name: SoundName): SoundDefinition {
  return soundCatalogue[name];
}
