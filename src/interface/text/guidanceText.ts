// What the goal card says: the next step towards the current goal, what is
// stuck and how to mend it, or what the player is waiting for. Written in
// the foreman's voice (see "Voice" in docs/GAME_DESIGN.md): the instruction
// always comes through plainly, the flavour rides along.

import type { GameData, ResourceKind } from '../../game-data';
import { joinAsSentence } from './listWords';

/** "wood", "iron ore": a resource's name as it reads inside a sentence. */
export function resourceWords(data: GameData, resource: ResourceKind): string {
  return data.resources[resource].displayName.toLowerCase();
}

/** "food, wood and stone". */
export function resourceListWords(data: GameData, resources: readonly ResourceKind[]): string {
  return joinAsSentence(resources.map((resource) => resourceWords(data, resource)));
}

function capitalised(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "a lumber camp", "an iron mine". */
function withArticle(name: string): string {
  const lowerCase = name.toLowerCase();
  return /^[aeiou]/.test(lowerCase) ? `an ${lowerCase}` : `a ${lowerCase}`;
}

/** "the lumber camp", but "Cottage No. 12" as it stands: a numbered name is already particular. */
export function theBuildingWords(name: string): string {
  return /No\. /.test(name) ? name : `the ${name.toLowerCase()}`;
}

export const guidanceText = {
  heading: 'Next up',
  problemHeading: 'Hitch',
  waitingHeading: 'Meanwhile',
  showMe: 'Show me',

  // First timber
  buildLumberCamp: (reachTiles: number) =>
    `Build a lumber camp beside the forest, within ${reachTiles} tiles of the depot, so its wood rolls straight in.`,
  farmWhileYouWait: 'The wood is on its way. Meanwhile, build a farm by the depot so nobody works on an empty stomach.',
  waitForWood: (remaining: number) => `The saws are singing. ${remaining} more wood and the goal is yours.`,

  // A roof and a meal
  buildFarm: 'Build a farm on fertile soil near the depot. Full bellies, faster hands.',
  buildCottage: (housed: number, required: number) =>
    `Build another cottage within a short stroll of the depot. ${housed} of ${required} workers have a roof so far.`,
  waitForMeals: (served: number, required: number) =>
    `Supper is served: ${Math.floor(served)} of ${required} meals so far. Another cottage means more mouths and quicker meals.`,

  // Iron horse
  buildProducerForRailway: (producerName: string) =>
    `Build ${withArticle(producerName)} a little beyond the depot's reach. A train will fetch what it makes.`,
  moreHandsForRailway: (producerName: string) =>
    `${producerName} is short-handed, so the train waits for loads. Build a cottage a short walk from it.`,
  waitForCargo: (carried: number, required: number) =>
    `Choo-choo. The trains have hauled ${Math.floor(carried)} of ${required} loads. Sit back and watch them go.`,

  // Railway steps, wherever they are needed
  goodsNotCollected: (producerName: string, goods: string, storehouseName: string) =>
    `${producerName}'s ${goods} has no way to the ${storehouseName.toLowerCase()}. Build a station beside it and a train will fetch it.`,
  stationBeside: (buildingName: string) => `Build a station beside the ${buildingName.toLowerCase()}, so trains can call there.`,
  stationAtStorehouse: (storehouseName: string) =>
    `Build a station near the ${storehouseName.toLowerCase()} too. That is where the train unloads.`,
  connectStations: (fromName: string, toName: string) =>
    `Tap here to lay track from ${fromName} to ${toName}. The rails route themselves.`,

  // Workers and food
  needsWorkers: (workplaceName: string) => `${workplaceName} has nobody to work it. Build a cottage a short walk away.`,
  everyoneBusy: (workplaceName: string) =>
    `Every worker already has a job. Build another cottage near ${workplaceName} for fresh hands.`,
  nobodyCanReach: (workplaceName: string) =>
    `Nobody lives within walking distance of ${workplaceName}. Build a cottage close by.`,
  cottageOutOfReachOfFood: (cottageName: string) =>
    `${cottageName} is too far from any food. Tap to knock it down for a full refund, then build it nearer the depot.`,
  storesOutOfFood: 'The pantry shelves are bare. Build a farm the depot can reach.',
  shipFoodOverseas: "The iron island's pantry is bare. Tap to put food on the ship's load.",
  noFoodToShip: 'The ship has no food to carry: the home harbour holds none. Build a farm beside it.',
  foodOnTheShip: 'The iron island is out of food until the ship docks. A busy farm at home keeps it coming.',

  // Construction
  constructionUnderWay: (theBuilding: string, secondsToGo: number) =>
    `The crew is still raising ${theBuilding}: about ${secondsToGo} seconds to go.`,
  constructionByPioneers: (theBuilding: string, secondsToGo: number) =>
    `The company's pioneers are raising ${theBuilding}: about ${secondsToGo} seconds to go.`,
  constructionByCompanyCrewAlone: (theBuilding: string, secondsToGo: number) =>
    `Nobody is free to build ${theBuilding}, so the company crew plods on alone: about ${secondsToGo} seconds. Free hands would hurry it along.`,
  waitForSettlers: (cottageName: string, secondsPerSettler: number) =>
    `Settlers are on their way to ${cottageName}: a newcomer about every ${secondsPerSettler} seconds. They will take up the work.`,
  settlersNeedWork: (producerName: string) =>
    `Settlers only come where there is work. Build ${withArticle(producerName)} by the stores and newcomers will follow.`,
  staffWhileItRises: (workplaceName: string) =>
    `${workplaceName} is going up, but nobody will be free to work it. Build a cottage a short walk away while the crew finishes.`,

  // Population
  morePeopleThanPosts: (count: number, producerName: string) =>
    `${count} people have no work: every post is taken. Build ${withArticle(producerName)} by the stores to put them to use.`,
  morePostsThanPeople: (count: number, workplaceName: string) =>
    `${count} posts stand empty with nobody coming to fill them. Build a cottage a short walk from ${workplaceName}.`,

  // Shortfalls
  savingUp: (buildingName: string, amount: number, goods: string) =>
    `Saving up for ${withArticle(buildingName)}: ${amount} more ${goods} to go. It is coming in nicely.`,
  buildProducerFor: (producerName: string, goods: string, wantedName: string) =>
    `${capitalised(withArticle(wantedName))} needs more ${goods} than you have. Build ${withArticle(producerName)} to make some.`,
  noWayToMakeYet: (goods: string, wantedName: string) =>
    `Short of ${goods} for ${withArticle(wantedName)}, with no way to make more just yet. Keep the current goal ticking over.`,
  demolishToRecover: (buildingName: string, neededName: string) =>
    `The stores are too thin for ${withArticle(neededName)}. Knock down ${buildingName}: you get back every plank it cost.`,
  addToShipLoad: (goods: string, wantedName: string) =>
    `The iron island needs ${goods} for ${withArticle(wantedName)}. Tap to add it to the ship's load.`,
  shipBringsSupplies: (goods: string, wantedName: string) =>
    `The ship is bringing ${goods} for ${withArticle(wantedName)}. Ships are slow, but they get there.`,

  // Set sail
  buildHarbourAtHome: 'Build a harbour on the shore that faces the iron island.',
  buildHarbourOverseas: 'Now build a harbour on the iron island. Home pays for this one and ships it over.',
  chartSeaRoute: 'Tap here to open a sea route between your two harbours.',

  // Foothold
  loadShipOutbound: (goods: string) => `Tap to load the ship with ${goods} for the iron island. It needs all three to get going.`,
  buildIronMine: 'Build an iron mine on an ore deposit near the iron harbour.',
  waitForOre: 'The miners are digging. First ore is moments away.',

  // First pour
  loadShipReturn: (goods: string) => `Tap to have the ship bring ${goods} home on its way back.`,
  shipOnlyFood: 'The iron island is built. Tap to ship only food from now on, so wood and stone stay home for a smelter.',
  buildSmelter: 'Build a smelter by the home harbour, where the ore comes ashore.',
  smelterWaitingForInputs: (smelterName: string) =>
    `${smelterName} is waiting for ore and wood. The ship brings the ore; trains keep the harbour stocked with wood.`,
  waitForIron: (stored: number, required: number) =>
    `Iron is pouring: ${Math.floor(stored)} of ${required}. While it does, a second mine and smelter would speed things along.`,

  allGoalsReached: 'Every goal reached. The skies beckon. Keep building as you please.',
} as const;
