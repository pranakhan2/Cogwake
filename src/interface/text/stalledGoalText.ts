// What the goal card says when the goal has stopped moving and the usual
// advice is not helping: the likeliest hitch in how goods move, in the
// guide's voice, with what usually mends it.

export const stalledGoalText = {
  producerUnreachable: (name: string, goods: string) =>
    `The goal has stood still a while, and I think I see why. ${name} sits on a cartload of ${goods} that no cart can bring in: no storehouse it could go to has room. Make room, or build a storehouse or station with a train calling nearer.`,
  outputWithNowhereToGo: (name: string, goods: string) =>
    `The goal has stood still a while, and I think I see why. ${name} has ${goods} waiting, but every storehouse and served platform in cart reach is full of it. Make room, or put the goods to use.`,
  platformFull: (stationName: string, goods: string) =>
    `The goal has stood still a while, and I think I see why. The platform at ${stationName} is full of ${goods}, so trains cannot unload there. Carts to clear it, or a train to carry it off, would help.`,
  stationUnreachable: (stationName: string) =>
    `The goal has stood still a while, and I think I see why. Trains call at ${stationName}, but no cart reaches it, so goods neither get on nor off. A producer or storehouse within cart reach, or a road, would mend it.`,
  stationWithoutTrains: (stationName: string) =>
    `The goal has stood still a while, and I think I see why. No train calls at ${stationName}, so whatever waits on its platform stays put. Trains go where goods or riders are wanted: is anything at the other stations short of it, and is there a train on the line?`,
};
