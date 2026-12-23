// What the goal card says: the next step towards the current goal, what is
// stuck and how to mend it, or what the player is waiting for. Written in
// the voice of the guide, the company surveyor (see "Voice" in
// docs/GAME_DESIGN.md): the instruction always comes through plainly, the
// flavour rides along.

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

  // First line
  buildLumberCamp: (cartRangeSeconds: number) =>
    `Rails want timber. A lumber camp by the forest, no more than a ${cartRangeSeconds}-second cart trip from the depot, would keep the planks coming.`,
  anotherLumberCamp: (woodShort: number) =>
    `The loop wants ${woodShort} more wood than the stores hold. Another lumber camp in the depot’s cart reach costs little and would bring it in a good deal faster.`,
  buildFarm: 'A farm on fertile soil near the depot, I think. Crews lay rails better on a full stomach.',
  buildQuarry: 'Track eats stone, I’m afraid. A quarry by the rocks, in the depot’s cart reach, would keep it fed.',
  layFirstLoop:
    'Time for rails. Draw your line out from the depot, past the spot I have ringed, and bring it back to where it began. It wakes once it is a loop. Tap to take up the track tool.',
  layItInStretches: 'It costs more than your stores can hold, so lay it a stretch at a time.',
  carryLineBackRound: 'Your line stops short. Carry it on from its end, back round to where it began, and it wakes. Tap to take up the track tool.',
  carryLineToTheTrack: 'Your line stops short. Carry it back to the track to wake it. Tap to take up the track tool.',
  lineCannotWake: (reason: string) => `That line is closed but cannot wake. ${reason} The Remove tool takes it up for a full refund.`,
  waitForTrack: (secondsToGo: number) => `The navvies are laying track: about ${secondsToGo} seconds to go. I am timing them.`,
  placeDepotStation: 'Rails down, and nicely straight. A station beside the depot lets its carts load the trains. Tap to put one there.',
  placeFarStation: 'Now one some way round the loop, so a train has somewhere to go. Tap to put it there.',
  laySideLoopForStation:
    'This loop has no straight stretch far enough from the first station for another. Draw a side loop out past the spot I have ringed and back onto the track, and the second station can go out there.',
  loopTooTight: 'This loop is too tight for a second station, and leaves no way to add a side loop. The Remove tool takes it up for a full refund; draw a bigger one.',
  placeStationOnTrack: 'A railway wants two stations. Tap to put one on a straight piece of the loop.',

  // Iron horse
  buyTrain: (cost: string) => `A railway without a train is a very long bench. Tap to buy one with a goods wagon and a carriage (${cost}).`,
  placeStationByTheStores: 'No cart from the stores reaches a platform, so the trains have nowhere to bring goods. Put a station on the ringed track, where the depot’s carts can get to it.',
  placeStationForTrainWork:
    'The train has nothing to fetch: every producer is in the depot’s reach. A station out here, beyond it, would let a lumber camp or quarry send its goods by rail. Tap to put it there.',
  laySideLoopForTrainWork:
    'The train has nothing to fetch: the whole line lies in the depot’s reach. Draw a side loop out past the spot I have ringed and back onto the track; a station out there would let a lumber camp or quarry send its goods by rail.',
  buildProducerForRailway: (producerName: string) =>
    `${capitalised(withArticle(producerName))} by the far station, out of the depot’s reach, would give the train something worth fetching.`,
  moreHandsForRailway: (producerName: string) =>
    `${producerName} is short-handed, so the train waits for loads. A cottage a short walk from it would sort that out.`,
  waitForTrainLoads: (delivered: number, required: number) =>
    `${Math.floor(delivered)} of ${required} goods and riders set down by train so far, by my count. Do sit back and watch it go round.`,

  // Road inland
  buildProducerForRoad: (producerName: string) =>
    `Carts only get so far over rough ground. ${capitalised(withArticle(producerName))} a little beyond their reach, where a road could bring it in, would show what roads are for.`,
  /** Added to what is cut off from what, where a road can be offered. */
  tapForTheRoad: 'A road would help. Tap and I will stake it out.',
  waitForRoad: (secondsToGo: number) => `The road gang is at it: about ${secondsToGo} seconds to go.`,
  waitForRoadGoods: (brought: number, required: number) =>
    `The carts are rattling down the new road: ${Math.floor(brought)} of ${required} loads in. Not bad at all.`,

  // Reach farther
  layBranch: 'That shore past the loop would make a fine harbour; I have taken the soundings. Draw a side loop out from the track towards the spot I have ringed and bring it back onto the track.',
  drawABranch: 'Reach farther with a side loop: start on a straight piece of track, draw out and back onto the track. Track, in the build menu.',
  waitForBranch: (secondsToGo: number) => `The side loop is going down: about ${secondsToGo} seconds to go.`,

  // Harbour built
  laySideLoopToTheShore: 'No place on the track serves the shore, so a harbour there would stand idle. Draw a side loop out past the spot I have ringed and bring it back onto the track.',
  placeShoreStation: 'No cart reaches the shore yet. A station on the track nearest it would keep a harbour there stocked by train. Tap to put one there.',
  placeBranchStation: 'A station out on the side loop, by the harbour site, would keep the harbour stocked by train. Tap to put one there.',
  lengthenTrain: 'More stations, more goods. Tap to give the train three goods wagons and its carriage.',

  // Wherever they are needed
  aLineOfTrack: 'line of track',
  aStation: 'station',
  aTrain: 'train',
  aRoad: 'road',
  moreWagons: 'longer train',
  buildingInTheWay: (buildingName: string) => `${buildingName} stands right where the line wants to run. Knock it down and every plank it cost comes back.`,
  drawFirstLine: 'Rails next. Draw a loop of track round past the depot and back to where you started: Track, in the build menu.',
  roadForGoods: (producerName: string, goods: string) =>
    `${producerName}’s ${goods} sits waiting: no cart comes for it. Tap to see a road on the map; build it and the carts will trundle over.`,
  longHaulGoods: (producerName: string, goods: string, hubName: string, affordableNow: readonly string[]) =>
    `${producerName}’s ${goods} comes in slowly, by long haul from ${hubName}, but it does come. A road, a depot nearer or a station with a train calling would speed it up` +
    (affordableNow.length === 0 ? ', once the stores can pay for one.' : `; the stores can pay for ${joinAsSentence(affordableNow)} right now.`),
  freeTrainOnItsWay: 'The loop is laid, and the company is sending its first train free, as promised. It will be on the rails any moment.',
  freeTrainArrived: 'Here she comes: the company’s gift, your first train, free with the loop. She will start fetching goods round it at once.',
  aRoadNearer: 'a road',
  aDepotNearer: 'a depot nearer',
  aFirstTrain: 'a train',
  roadSpeedsLongHaul: (producerName: string, goods: string, hubName: string) =>
    `${producerName}’s ${goods} comes in slowly, by long haul from ${hubName}. A road would bring the carts over much quicker, and the stores can pay for it: tap to see it on the map.`,
  landWorkedOut: (producerName: string, goods: string) =>
    `${producerName} has worked the land in its reach bare: no ${goods} is left to take. Tap to knock it down for a full refund; its hands will find other work while the land grows back.`,
  nothingFetchesGoods: (producerName: string, goods: string) =>
    `No cart reaches ${producerName}’s ${goods}, and no road would help. Tap to knock it down for a full refund, then build it nearer a depot.`,
  nothingFetchesGoodsAnywhere: (producerName: string, goods: string) =>
    `No cart reaches ${producerName}’s ${goods}, and nowhere nearer is free for one. A station or depot within a cart trip of it would bring the goods in.`,
  cartsBusy: (farmName: string, roadSpeedup: number) =>
    `The carts cannot keep up, and ${farmName}’s grain is piling up. Tap to see a road for them: carts run ${roadSpeedup} times as fast on one.`,
  roadEndsAtFullStores: (producerName: string, goods: string) =>
    `The road from ${producerName} ends at stores full of ${goods}, so its carts have nowhere to unload. Another depot beside them would give it room.`,
  storesFull: 'The depot is bursting at the seams, so trains and carts have nowhere to unload. Another depot by a far station would give them room.',

  // Workers and food
  needsWorkers: (workplaceName: string) => `${workplaceName} has nobody to work it. A cottage a short walk away would put that right.`,
  everyoneBusy: (workplaceName: string) =>
    `Every worker already has a job, bless them. Another cottage near ${workplaceName} would bring fresh hands.`,
  nobodyCanReach: (workplaceName: string) =>
    `Nobody lives within walking distance of ${workplaceName}. A cottage close by would do it.`,
  cottageOutOfReachOfFood: (cottageName: string) =>
    `${cottageName} is too far from any food. Tap to knock it down for a full refund, then build it nearer the depot.`,
  storesOutOfFood: 'The pantry shelves are bare. A farm the depot’s carts can reach would fill them.',
  foodRunningShort: 'The pantries are emptying faster than the fields can fill them. Another farm near the depot would even the sums.',
  shipFoodOverseas: (theIsland: string) => `The pantry on ${theIsland} is bare. Tap to put grain on the ship's load.`,
  noFoodToShip: 'The ship has no grain to carry: the home harbour holds none. A farm beside it would help.',
  foodOnTheShip: (theIsland: string, vessel = 'ship') => `${capitalised(theIsland)} is out of food until the ${vessel} docks. A busy farm at home keeps it coming.`,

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
    `Settlers only come where there is work. ${capitalised(withArticle(producerName))} by the stores and newcomers will follow.`,
  staffWhileItRises: (workplaceName: string) =>
    `${workplaceName} is going up, but nobody will be free to work it. A cottage a short walk away, while the crew finishes?`,

  // Population
  morePeopleThanPosts: (count: number, producerName: string) =>
    `${count} people have no work: every post is taken. ${capitalised(withArticle(producerName))} by the stores would put them to use.`,
  morePostsThanPeople: (count: number, workplaceName: string) =>
    `${count} posts stand empty with nobody coming to fill them. A cottage a short walk from ${workplaceName} would do it.`,

  // Shortfalls
  savingUp: (buildingName: string, amount: number, goods: string) =>
    `Saving up for ${withArticle(buildingName)}: ${amount} more ${goods} to go. It is coming in nicely.`,
  buildProducerFor: (producerName: string, goods: string, wantedName: string) =>
    `${capitalised(withArticle(wantedName))} needs more ${goods} than you have. ${capitalised(withArticle(producerName))} would make some.`,
  noWayToMakeYet: (goods: string, wantedName: string) =>
    `Short of ${goods} for ${withArticle(wantedName)}, with no way to make more just yet. Keep the current goal ticking over.`,
  demolishToRecover: (buildingName: string, neededName: string) =>
    `The stores are too thin for ${withArticle(neededName)}. Knock down ${buildingName}: you get back every plank it cost.`,
  addToShipLoad: (theIsland: string, goods: string, wantedName: string, vessel = 'ship') =>
    `${capitalised(theIsland)} needs ${goods} for ${withArticle(wantedName)}. Tap to add it to the ${vessel}'s load.`,
  shipHomeLoad: (theIsland: string, goods: string, wantedName: string, vessel = 'ship') =>
    `Home has run out of ${goods} for ${withArticle(wantedName)}, but ${theIsland} has some. Tap to have the ${vessel} bring it back.`,
  shipBringsSupplies: (goods: string, wantedName: string, vessel = 'ship') =>
    `The ${vessel} is bringing ${goods} for ${withArticle(wantedName)}. ${capitalised(vessel)}s are slow, but they get there.`,

  // Set sail
  harbourOutOfReach: 'No cart reaches the harbour, so the ship sails with an empty hold. Tap to see a road to it, ready to build.',
  buildHarbourAtHome: 'Harbours are open. One on the shore by the branch, where a station’s carts reach it, would be just the thing.',
  buildHarbourOverseas: 'Now a harbour on the iron island, by the ore. Home pays for this one and ships it over.',
  chartSeaRoute: 'Two harbours, and the sea between them doing nothing. Tap to open a route.',
  waitForLanding: (landed: number, required: number) => `The ship is plying the strait: ${Math.floor(landed)} of ${required} loads landed on the iron island so far.`,

  // Foothold
  loadShipOutbound: (goods: string) => `Tap to load the ship with ${goods} for the iron island. It needs all three to get going.`,
  buildCottageOverseas: 'Iron mines are open. First a cottage by the iron harbour, so the miners have a roof while the mine goes up.',
  shipWhatIsShort: (theIsland: string, goods: string) => `${capitalised(theIsland)} has plenty of some things and too little of others. Tap to ship only ${goods}, so the hold carries what it is short of.`,
  shipOnlyFoodOverseas: 'The iron island has the wood and stone it needs. Tap to ship only grain from now on, so there is room in the hold for it.',
  buildIronMine: 'Now an iron mine on the ore, in the iron harbour’s cart reach, and the digging can start.',
  waitForOre: 'The miners are digging. First ore is moments away; I have my watch out.',

  // First pour
  loadShipReturn: (goods: string) => `Tap to have the ship bring ${goods} home on its way back.`,
  shipOnlyFood: 'The iron island is built. Tap to ship only grain from now on, so wood and stone stay home for a smelter.',
  buildSmelter: 'Smelters are open. One by the home harbour, where the ore comes ashore, would set the iron pouring.',
  smelterWaitingForInputs: (smelterName: string) =>
    `${smelterName} is waiting for ore and wood. The ship brings the ore; trains keep the harbour stocked with wood.`,
  waitForIron: (stored: number, required: number) =>
    `Iron is pouring: ${Math.floor(stored)} of ${required}. While it does, a second mine and smelter would speed things along.`,

  allGoalsReached: 'Every goal reached, and not a figure out of place. I have put my pencil down. Build as you please.',
} as const;
