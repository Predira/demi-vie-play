import { TIME } from './balance.js';

// One specialist team per threshold. A change of assignment ties that team
// up for a game day. No additional resource type or free room production.
export const WORK_RULES = Object.freeze({
  setupTicks: TIME.TICKS_PER_DAY,
  shapes: Object.freeze(['vault', 'round']),
});

const work = (roomType, w, h, bonus, depth = 0) => Object.freeze({ roomType, w, h, bonus, depth });
const group = (id, demie, left, right) => Object.freeze({ id, demie, options: Object.freeze([left, right]) });

export const WORK_GROUPS = Object.freeze([
  group('supplies', 2, work('filterPlant', 6, 4, .20), work('insectFarm', 6, 4, .20)),
  group('life', 6, work('commons', 8, 5, 4), work('workshop', 8, 4, .25)),
  group('future', 9, work('hydroponics', 9, 5, .30, 40), work('lab', 8, 4, .30)),
]);

const options = WORK_GROUPS.flatMap(g => g.options.map(w => [w.roomType, Object.freeze({ ...w, group: g })]));
export const WORK_TYPES = Object.freeze(Object.fromEntries(options));

export function workFor(roomType) {
  return Object.hasOwn(WORK_TYPES, roomType) ? WORK_TYPES[roomType] : null;
}
