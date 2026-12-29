# Walkable routes, obstacles and encounter slots (FP-43, roadmap T08)

Scope: the 3D pilot slice only (Mid lane, the central bridge, one jungle approach), inside the spike build (`ui/src/spike/blockout/nav/`). The shipped 2D Arena keeps its FP-27 fixed spots and FP-24 placement unchanged. Nothing here imports `three`, writes a task, or carries XP or credit.

## Data (`navTypes.ts`, `pilotNav.ts`)

Four sets, kept apart:

| Set | Meaning | Pilot content |
|---|---|---|
| walkable surfaces | where an actor may stand, before clearance | Mid lane band, jungle approach band, east clearing disc |
| blocker footprints | where it may not | river (water plus bank), two rocks that leave a narrow lane gap, one tree trunk |
| visual prop bounds | what is drawn; never tested for movement | river water, rock bounds, tree canopy (wider than its trunk) |
| click shapes | picking radius per kind | Bot 0.9, task 0.8 |

The deck is explicit data (`Deck`: centre, tangent, length, usable half-width between the rails, height 0.8). Everything derives from `PILOT` in `worldConfig.ts`. `NAV_REVISION` (`routes`, `obstacles`) is bumped by hand when the data changes; seats and cached paths are keyed by it. The rocks and tree are proposed development blockers and are not drawn in the blockout scene; the route overlay shows them. T10 owns the real tree.

Actor clearance is 0.8 (a proposed presentation choice). A surface shrinks by it and a blocker grows by it, so a point test is also a swept-footprint test.

## Search (`pathfinder.ts`)

Grid A* over 0.5 unit cells, 8 neighbours, no diagonal past a blocked corner, fixed tie-breaks, at most 40,000 expansions. Two layers: `ground` and `deck`. The river blocks ground, so a crossing must use the deck; a layer change is only allowed between neighbouring cells that are both walkable. A pull drops waypoints only when every 0.1 unit sample of the straight line is walkable in one layer. `samplePath` returns the point at an arc distance, so speed is steady around corners. Hover height is a visual offset added by the marker; it never changes walkability.

## Slots and reservations (`slots.ts`, `assignment.ts`)

- Slots are rows (2 units apart, three across: centre, left, right) along the lane from the bridge outward on each side, plus two rings in the clearing. A slot exists only if it is walkable, at least a click diameter from every earlier slot, and reachable from its pool's entry. Ids come from side and row (`ally:r3l`), so a given config always names a slot the same way. If the entries are cut apart there is no lane, and each side stages in a grid round its own entry.
- Bots take the allied slots, then the clearing. Tasks take the foe slots. A pair is `staged` when a path joins its two seats and is at least 10 units long; `no-route` and `too-close` are reported, never hidden.
- Input is sorted by id before seating. A seated actor keeps its slot while the slot stays valid, so a poll that changes nothing changes nothing, and a newcomer or a departure moves nobody else. Engaged newcomers take the lowest free slot first.
- When a pool is full the actor has no seat: it gets no marker, appears in `listOnly`, and stays in the frame and the compact List. A task is never dropped from the authoritative list.
- Population is not capped. Capacity today: 23 allied slots, 9 clearing slots, 19 foe slots.

## Movement (`navigator.ts`)

The first frame seats everything at once. Later, a newcomer walks from its entry to its slot at 9 units a second; an actor whose slot changes walks from where it stands; a removed actor loses its walk. Motion off (reduced motion, hidden tab) seats everyone at once. Walking is decoration: task data, XP display and selection come from the frame and never wait for it, and a later decorative attack may wait for `arrived`.

## Overlay

The spike panel's "Route overlay" button draws walkable surface, deck, visual bounds, footprints, inflated footprints, slots (filled when used) and each staged pair's path. The readout line "routes" shows the revisions, seated count, list-only count and pairs with no route. Two development query flags exist in a spike build only: `?navwall=1` walls the lane (no route) and `?navbots=N` draws the first N Bots and their tasks.
