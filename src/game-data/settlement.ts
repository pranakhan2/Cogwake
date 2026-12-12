// How people come to an island. A finished cottage starts empty; settlers
// arrive one at a time while the island has a spare bed, food within reach
// of that bed, and work waiting for hands (free posts or building sites).
// They come quicker when the people already there are well fed.

export interface SettlementSettings {
  /** Seconds between settlers while the island's residents are hungry, or nobody lives there yet. */
  readonly secondsBetweenSettlers: number;
  /** Seconds between settlers while every resident is fed; in between, in proportion to the share fed. */
  readonly secondsBetweenSettlersWhenWellFed: number;
}

export const settlementSettings: SettlementSettings = {
  secondsBetweenSettlers: 12,
  secondsBetweenSettlersWhenWellFed: 6,
};
