// The scripted player's plans for the vertical slice, as lists of small
// named steps a human might follow. The player places what it can see is
// sensible (producers inside a storehouse's reach, cottages a short walk
// from work and food) and lays a railway or a sea route where goods have to
// travel. Both plans play the home island the same way; they differ in
// where the iron is smelted.

import {
  buildAnotherLumberCampInDepotReach,
  buildCottageBetween,
  buildCottageForDistantProducer,
  buildFarmOnNearestFertileSoilToDepot,
  buildHomeHarbourFacingIronIsland,
  buildIronHarbourNearOre,
  buildLumberCampBesideNearestForestToDepot,
  buildQuarryBesideNearestRockToDepot,
  buildSecondFarmNearDepot,
  buildSecondLumberCampBeyondDepotIfQuarryIsInReach,
  buildStationBesideDepot,
  buildStationServingDistantProducer,
  layRailwayFromDistantStationToDepot,
  openSeaRouteToIronIsland,
} from './homeIslandSteps';
import { PlayerNotes, whenStillShortOfWorkers } from './playerNotes';
import { waitForMilestone } from './playerSteps';
import type { PlayerStep } from './scriptedPlayer';
import {
  buildCottageBesideIronDepot,
  buildIronDepotBesideOre,
  buildIronMineBesideIronDepot,
  buildIronStationServing,
  buildSmelterBesideIronDepot,
  layIronIslandRailway,
} from './smeltOnIronIslandSteps';
import {
  buildCottageForSmelterWorkers,
  buildCottageOnIronIsland,
  buildIronMineNearIronHarbour,
  buildSmelterBesideHomeHarbour,
  buildStationBesideHomeHarbour,
  extendRailwayToHarbour,
  setManifest,
} from './shipOreHomeSteps';

/** The plan most players will follow: mine on the iron island, ship the ore home and smelt it by the harbour. */
export function shipOreHomePlan(): PlayerStep[] {
  const notes = new PlayerNotes();
  return [
    ...homeIslandOpening(notes),
    // Foothold
    buildStationBesideHomeHarbour(notes),
    extendRailwayToHarbour(notes),
    setManifest(notes, 'outbound', ['food', 'wood', 'stone'], 'ship food, wood and stone out to the iron island'),
    setManifest(notes, 'return', ['ironOre'], 'ship iron ore back home'),
    buildCottageOnIronIsland(notes),
    buildIronMineNearIronHarbour(notes),
    waitForMilestone('foothold'),
    // First pour
    setManifest(notes, 'outbound', ['food'], 'ship only food out now the foothold is built'),
    buildSmelterBesideHomeHarbour(notes),
    whenStillShortOfWorkers(notes, 'smelter', buildCottageForSmelterWorkers(notes)),
    waitForMilestone('firstPour'),
  ];
}

/**
 * The other way round: keep the ore on the iron island, collect it in a depot
 * beside the mine and smelt it there, with a short railway from the harbour
 * bringing the food and wood the ship carries.
 */
export function smeltOnIronIslandPlan(): PlayerStep[] {
  const notes = new PlayerNotes();
  return [
    ...homeIslandOpening(notes),
    // Foothold
    buildStationBesideHomeHarbour(notes),
    extendRailwayToHarbour(notes),
    setManifest(notes, 'outbound', ['food', 'wood', 'stone'], 'ship food, wood and stone out to the iron island'),
    buildCottageOnIronIsland(notes),
    buildIronDepotBesideOre(notes),
    buildIronMineBesideIronDepot(notes),
    buildCottageBesideIronDepot(notes, 'ironDepotCottage'),
    waitForMilestone('foothold'),
    // First pour
    buildIronStationServing(notes, 'ironHarbour', 'ironHarbourStation'),
    buildIronStationServing(notes, 'ironDepot', 'ironDepotStation'),
    layIronIslandRailway(notes),
    buildSmelterBesideIronDepot(notes),
    whenStillShortOfWorkers(notes, 'smelter', buildCottageBesideIronDepot(notes, 'smelterCottage')),
    waitForMilestone('firstPour'),
  ];
}

/** First timber to Set sail: the same in every plan. */
function homeIslandOpening(notes: PlayerNotes): PlayerStep[] {
  return [
    // First timber
    buildLumberCampBesideNearestForestToDepot(notes),
    buildCottageBetween(notes, 'firstCottage', 'lumberCamp'),
    buildFarmOnNearestFertileSoilToDepot(notes),
    buildCottageBetween(notes, 'secondCottage', 'farm'),
    waitForMilestone('firstTimber'),
    // A roof and a meal
    buildQuarryBesideNearestRockToDepot(notes),
    buildCottageBetween(notes, 'thirdCottage', 'quarry'),
    buildAnotherLumberCampInDepotReach(notes),
    waitForMilestone('aRoofAndAMeal'),
    // Iron horse
    buildSecondLumberCampBeyondDepotIfQuarryIsInReach(notes),
    buildStationServingDistantProducer(notes),
    buildStationBesideDepot(notes),
    layRailwayFromDistantStationToDepot(notes),
    whenStillShortOfWorkers(notes, 'distantProducer', buildCottageForDistantProducer(notes)),
    waitForMilestone('ironHorse'),
    // Set sail
    buildSecondFarmNearDepot(notes),
    buildHomeHarbourFacingIronIsland(notes),
    buildIronHarbourNearOre(notes),
    openSeaRouteToIronIsland(notes),
    waitForMilestone('setSail'),
  ];
}
