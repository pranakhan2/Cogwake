// The scripted player's plan for the vertical slice, as a list of small
// named steps a human might follow, in the order the goals teach: producers
// and cottages round the depot; the first stretch of a planned loop with two
// stations; the rest of the loop, which brings the free first train; a road
// bringing a far producer within the carts' reach; a branch towards the shore; the harbour, a sea route
// and a foothold on the iron island; and a smelter for the ore shipped home.
// Chores at every look: roads to buildings no cart serves, and a fresh camp
// or quarry where the last one has worked out its land.

import {
  buildCottageNear,
  buildDistantProducer,
  buildInDepotReach,
  buildQuarryInDepotReachIfAny,
  depotTile,
  layFirstStretch,
  placePlannedStation,
  surveyTheLoop,
} from './homeIslandSteps';
import { buildDepotWhenStoresAreFull, buildProducerForARoad, layClosingStretch, layRoadToRoadProducer, lengthenTheTrain, waitForTrackWorks } from './laterHomeSteps';
import { PlayerNotes, whenStillShortOfWorkers } from './playerNotes';
import { waitForMilestone, waitForMilestoneWatching } from './playerSteps';
import type { PlayerPlan, PlayerStep } from './scriptedPlayer';
import { connectBuildingsNoCartServes } from './chores';
import { replaceWorkedOutProducers } from './landChores';
import { buildCottageForSmelter, buildSmelterBesideHomeHarbour } from './smelterSteps';
import {
  buildCottageOnIronIsland,
  buildHomeHarbour,
  buildIronHarbourNearOre,
  buildIronMineNearIronHarbour,
  chooseHarbourSite,
  layBranchTowardsHarbour,
  openSeaRouteToIronIsland,
  setManifest,
} from './seaSteps';

/** Mine on the iron island, ship the ore home and smelt it by the harbour. */
export function shipOreHomePlan(): PlayerPlan {
  const notes = new PlayerNotes();
  const distantStationTile = (game: Parameters<PlayerStep['attempt']>[0]) => notes.station(game, 'distantStation')?.tile ?? depotTile(game);
  const steps = [
    surveyTheLoop(notes),
    buildInDepotReach(notes, 'lumberCamp', 'lumberCamp'),
    buildCottageNear(notes, 'firstCottage', 'lumberCamp', depotTile),
    buildInDepotReach(notes, 'farm', 'farm'),
    buildCottageNear(notes, 'secondCottage', 'farm', depotTile),
    // First line
    layFirstStretch(notes),
    buildQuarryInDepotReachIfAny(notes),
    waitForTrackWorks(notes, 'wait for the builders to lay the first stretch'),
    placePlannedStation(notes, 'depotStation'),
    placePlannedStation(notes, 'distantStation'),
    waitForTrackWorks(notes, 'wait for the builders to put up the stations'),
    waitForMilestone('firstLine'),
    whenStillShortOfWorkers(notes, 'lumberCamp', buildCottageNear(notes, 'lumberCottage', 'lumberCamp', depotTile)),
    // Iron horse: close the loop, and the company sends the first train free.
    // The distant producer goes up first: until the train comes, its goods (stone, on an island
    // with no rock in the depot's reach) come in by long haul and pay for the closing stretch.
    buildDistantProducer(notes),
    whenStillShortOfWorkers(notes, 'distantProducer', buildCottageNear(notes, 'workersCottage', 'distantProducer', distantStationTile)),
    layClosingStretch(notes),
    waitForTrackWorks(notes, 'wait for the builders to close the loop'),
    waitForMilestoneWatching('ironHorse', buildDepotWhenStoresAreFull(notes, 'secondDepot')),
    // Road inland
    buildProducerForARoad(notes),
    layRoadToRoadProducer(notes),
    whenStillShortOfWorkers(notes, 'roadProducer', buildCottageNear(notes, 'roadCottage', 'roadProducer', depotTile)),
    waitForMilestoneWatching('roadInland', buildDepotWhenStoresAreFull(notes, 'farDepot')),
    // Reach farther
    chooseHarbourSite(notes),
    layBranchTowardsHarbour(notes),
    waitForTrackWorks(notes, 'wait for the builders to lay the branch'),
    waitForMilestone('reachFarther'),
    // Harbour built
    buildHomeHarbour(notes),
    placePlannedStation(notes, 'harbourStation'),
    lengthenTheTrain(),
    waitForMilestone('harbourBuilt'),
    // Set sail
    buildIronHarbourNearOre(notes),
    openSeaRouteToIronIsland(notes),
    setManifest(notes, 'outbound', ['food', 'wood', 'stone'], 'ship food, wood and stone out to the iron island'),
    waitForMilestoneWatching('setSail', buildDepotWhenStoresAreFull(notes, 'thirdDepot')),
    // Foothold
    buildCottageOnIronIsland(notes),
    buildIronMineNearIronHarbour(notes),
    waitForMilestone('foothold'),
    // First pour
    setManifest(notes, 'return', ['ironOre'], 'ship iron ore back home'),
    setManifest(notes, 'outbound', ['food'], 'ship only food out now the foothold is built: the smelter needs the wood at home'),
    buildSmelterBesideHomeHarbour(notes),
    whenStillShortOfWorkers(notes, 'smelter', buildCottageForSmelter(notes, 'smelterCottage')),
    waitForMilestoneWatching('firstPour', buildDepotWhenStoresAreFull(notes, 'fourthDepot')),
  ];
  return { steps, chores: [connectBuildingsNoCartServes(notes), replaceWorkedOutProducers(notes)] };
}
