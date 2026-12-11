# Cogwake — Railways and Roads

*This replaces the transport rules in GAME_DESIGN.md sections 8 and 13
("drag station to station", automatic routing, catchment radius). Until the
code is migrated, GAME_DESIGN.md describes what is built and this document
describes where it is going.*

## Why

Most of the fun of a transport game is planning and laying track well. The
player, not the game, decides where the railway goes, and the land pushes
back: hills slow trains, water needs bridges, and a longer flat route may beat
a short steep one.

## Pillars

1. **The player draws the route.** Track goes exactly where it is drawn.
2. **One railway per island, growing into a loop.** A short first stretch is
   extended, branched and finally closed into a circuit that any number of
   trains share.
3. **The land matters.** Height, water and existing buildings shape every
   route, and the game shows what a route will cost and how fast it will run
   before the player commits.
4. **No signals, no deadlocks.** Trains look after themselves; the player
   plans track, stations and trains.
5. **Goods and people move visibly.** Nothing is collected by an invisible
   radius: carts and workers travel along roads and paths the player lays.

## The land

- Every tile has a **height level** (0 at the shore, rising inland to low
  hills of 3–4 levels). Rock is usually high ground.
- Islands have features worth planning around: broad hills with a gentle side
  and a steep side, bays and inlets, and at least one river or narrows that a
  loop must cross or go around.
- Height is part of the game state, generated from the seed. The 3D world
  draws the same heights the rules use.

## Laying track

- The player drags across the ground; track follows the drag from tile to
  tile through edge-neighbours. While dragging, a preview shows the route,
  its **length**, its **cost**, its **steepest climb**, any **bridges**, and
  what is blocking it if it cannot be built.
- Releasing shows a confirm/cancel prompt. Confirming pays the cost and lays
  the track as a building job (see "Built over time").
- Track may be extended from any end, branched from any straight piece, and
  removed stretch by stretch with most of its cost refunded.
- **Gradient:** adjacent track tiles may differ by at most one height level.
  A tile-to-tile step of one level is a *slope*.
- **Bridges:** track over water is a bridge. A bridge is straight, level,
  has a maximum span, and costs much more per tile.
- **Crossings:** track may cross a road at right angles (a level crossing).
  Track never crosses other track except at a junction.
- Track cannot pass through buildings.

## One railway per island

- The first track on an island may be laid anywhere. After that, new track
  must connect to the island's existing railway. An island has exactly one
  connected railway.
- **Main line.** The railway has one main line. While it has two ends it is
  an *open line*; when the player joins it back onto itself it becomes a
  **loop**. Closing the loop is a milestone moment.
- **Branches.** A branch is a dead-end spur leaving the main line at a
  junction. Branches reach awkward places (a mine up a valley, a harbour).
  A branch may not rejoin the railway (that would make a second loop).
- **Stations** are platforms placed on a straight piece of laid track. A train
  stops at every station it passes unless told to skip it.

## Trains

- The player buys trains for an island's railway and chooses each train's
  wagons. More wagons carry more and climb more slowly. Any number of trains
  may run.
- **On an open line** trains run as a convoy: all travel the same way,
  keeping their distance, and the whole convoy turns round when it has
  gathered at the end. Simple and safe, but slow — a reason to close the loop.
- **On a loop** every train runs round the same way (the player chooses
  which), keeping its distance from the train ahead. Trains never collide
  and never need signals.
- **Branches** hold one train at a time. A train reaching a junction runs up
  the branch to its end and back if the branch is free and the train serves
  it; otherwise it carries on round the main line.
- **Hills:** a train's speed on each tile depends on the slope and its
  weight: slower uphill, a little slower on bridges, full speed on the flat
  and downhill. Route previews and the railway panel show the lap time.
- **Cargo is automatic, with overrides.** Trains decide what to carry as now
  (producer output towards storehouses and consumers; supplies towards those
  who need them). The player may override per train: stations to skip,
  whether it serves branches, and per station what it must load, must not
  load, or must leave aboard.
- Trains carry passengers and freight together unless the player makes a
  train passenger-only or freight-only.

## Roads, carts and walking

- **Roads** are cheap paths drawn the same way as track. They may climb
  slopes, cross water on small bridges, and cross track at right angles.
- **Walking:** workers walk faster on roads and slower uphill off-road.
  Walking range is measured in time, so roads extend how far people can live
  from work, stations and food.
- **Hand carts replace the collection radius.** Each storehouse and station
  keeps a few carts. Carts fetch output from producers and deliver supplies
  to consumers, travelling along roads where they exist and across open
  ground (slowly) where they do not. A building is served only if a cart can
  reach it within the carts' range, which is also measured in time — so a
  road is what brings a distant quarry into reach of a station.
- The player can see every cart, and a building's panel says which
  storehouse or station serves it, how long the trip takes, and whether a
  road would help.

## Built over time

Track, roads, bridges and stations are building jobs like any other: paid for
when confirmed, then built piece by piece from the end nearest existing work,
by the island's builders. Trains use a stretch only when it is finished.

## Not in this round

Signals, passing sidings, tunnels, terraforming, road vehicles, and railways
that join two islands.
