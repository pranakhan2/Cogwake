// What the goal card says when the goal has stopped moving and the usual
// advice is not helping: the likeliest hitch in how goods move, in the
// foreman's voice, with what usually mends it.

export const stalledGoalText = {
  producerUnreachable: (name: string, goods: string) =>
    `The goal has not budged in a while. ${name} sits on a cartload of ${goods} that no cart can bring in, as no storehouse it can be hauled to has room for it: make room, or build a storehouse or station with a train calling nearer.`,
  outputWithNowhereToGo: (name: string, goods: string) =>
    `The goal has not budged in a while. ${name} has ${goods} waiting, but every storehouse and served platform in cart reach is full of it. Make room, or put the goods to use.`,
  platformFull: (stationName: string, goods: string) =>
    `The goal has not budged in a while. The platform at ${stationName} is full of ${goods}, so trains cannot unload more there. Carts to take it away, or a train that carries it off, would help.`,
  stationUnreachable: (stationName: string) =>
    `The goal has not budged in a while. Trains call at ${stationName}, but no cart reaches it, so goods neither get on nor off. A producer or storehouse within cart reach, or a road, would mend it.`,
  stationWithoutTrains: (stationName: string) =>
    `The goal has not budged in a while. No train calls at ${stationName}, so whatever waits on its platform stays put. Check the train's stops.`,
};
