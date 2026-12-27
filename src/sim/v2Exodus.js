import { TIME } from '../data/balance.js';
import { EXODUS } from '../data/surface.js';
import { SUPPLY_FORECAST_DAYS } from '../data/v2Exodus.js';
import { surfaceTemperature } from './climate.js';
import { RNG, hashString } from './rng.js';

const MONTH = EXODUS.DAYS_PER_MONTH;
const YEAR = EXODUS.FIRST_YEAR_MONTHS * MONTH;
const DAY = TIME.TICKS_PER_DAY;

// The projection and the exact first-departure search share each individual's
// roll. No colony RNG, simulated time or stock is advanced by either view.
export function firstYearLoss(seed, tick, month, id, cause, probability) {
  const rng = new RNG(hashString(`${seed}:exodus-first-year:${tick}:${month}:${id}:${cause}`));
  return rng.chance(probability);
}

function provisions(population, seeds, harvestDay, coldMonths) {
  const dailyFood = population * EXODUS.FOOD_PER_COLONIST_DAY;
  const crop = harvestDay === null ? 0 : seeds * EXODUS.HARVEST_FOOD_PER_SEED;
  // Eat before harvesting, even on the last growing day. The single crop
  // must also last until the last day of the projected year.
  return {
    food: Math.ceil(Math.max((harvestDay ?? YEAR) * dailyFood, YEAR * dailyFood - crop)),
    fuel: coldMonths * MONTH * EXODUS.FUEL_PER_COLD_DAY,
  };
}

/** Stores that would cover everyone, independent of deaths in this projection. */
export function firstYearNeeds(projection) {
  return provisions(projection.startingLiving, projection.startingKit.seeds ?? 0,
    projection.seedHarvestDay, projection.firstYear.months.filter((month) => month.temperature < 0).length);
}

// One temperature per date. Each 30-day mean is summed in the same order as
// the actual projection. The backward pass gives the first 90-day warm run
// starting on or after any departure date, so we never scan 360 days per date.
function* dailyClimates(startTick, endTick) {
  if (!Number.isFinite(startTick) || !Number.isFinite(endTick) || startTick > endTick) return;
  // Search now, including a partial day, then every following midnight.
  if (startTick % DAY !== 0) {
    const cold = [];
    let warm = 0;
    let harvestDay = null;
    for (let month = 0; month < EXODUS.FIRST_YEAR_MONTHS; month += 1) {
      let sum = 0;
      for (let day = 0; day < MONTH; day += 1) {
        const temp = surfaceTemperature(startTick / DAY + month * MONTH + day);
        sum += temp;
        warm = temp > EXODUS.HARVEST_MIN_TEMPERATURE ? warm + 1 : 0;
        if (warm === EXODUS.GROWING_SEASON_DAYS) harvestDay ??= month * MONTH + day + 1;
      }
      cold.push(sum < 0);
    }
    yield { tick: startTick, cold, harvestDay };
  }
  const firstDay = Math.ceil(startTick / DAY);
  const days = Math.floor(endTick / DAY) - firstDay + 1;
  if (days <= 0) return;
  const temperatures = Float64Array.from({ length: days + YEAR - 1 }, (_, day) => surfaceTemperature(firstDay + day));
  const coldStarts = new Uint8Array(temperatures.length - MONTH + 1);
  const harvests = new Int32Array(days);
  let harvest = Infinity;
  let warm = 0;
  for (let start = temperatures.length - 1; start >= 0; start -= 1) {
    warm = temperatures[start] > EXODUS.HARVEST_MIN_TEMPERATURE ? warm + 1 : 0;
    if (warm >= EXODUS.GROWING_SEASON_DAYS) harvest = start + EXODUS.GROWING_SEASON_DAYS;
    if (start < days && harvest <= start + YEAR) harvests[start] = harvest - start;
    if (start >= coldStarts.length) continue;
    let sum = 0;
    for (let offset = 0; offset < MONTH; offset += 1) sum += temperatures[start + offset];
    coldStarts[start] = sum < 0 ? 1 : 0;
  }
  for (let day = 0; day < days; day += 1) {
    const cold = [];
    for (let month = 0; month < EXODUS.FIRST_YEAR_MONTHS; month += 1) cold.push(coldStarts[day + month * MONTH]);
    yield { tick: (firstDay + day) * DAY, cold, harvestDay: harvests[day] || null };
  }
}

/** First continuous run of sampled departures without a single missed meal
 * or unheated month. A one-day opening is possible. Null end means the run
 * remained open throughout the search. No assumptions about future doses. */
export function firstSupplyWindow(sim, kit, {
  startTick = sim.tick,
  endTick = startTick + SUPPLY_FORECAST_DAYS * DAY,
} = {}) {
  const count = sim.colonists.filter((person) => person.health > 0 && !person.dead).length;
  if (!count) return null;
  let first = null;
  let last = null;
  for (const { tick, harvestDay, cold } of dailyClimates(startTick, endTick)) {
    const needs = provisions(count, kit.seeds ?? 0, harvestDay, cold.filter(Boolean).length);
    if ((kit.food ?? 0) >= needs.food && (kit.fuel ?? 0) >= needs.fuel) {
      first ??= tick;
      last = tick;
    } else if (first !== null) return { tick: first, throughTick: last };
  }
  return first === null ? null : { tick: first, throughTick: null };
}

/** The historical estimate includes lucky draws during shortages. Until the
 * first loss everyone eats, so we can stop at that roll and skip all dose
 * and score work. The winning date is then projected by the real engine. */
export function firstDeathlessTick(sim, kit, startTick, endTick) {
  const people = sim.colonists.filter((person) => person.health > 0 && !person.dead);
  if (!people.length) return null;
  const dailyFood = people.length * EXODUS.FOOD_PER_COLONIST_DAY;
  const heating = MONTH * EXODUS.FUEL_PER_COLD_DAY;
  const crop = (kit.seeds ?? 0) * EXODUS.HARVEST_FOOD_PER_SEED;
  departure: for (const { tick, harvestDay, cold } of dailyClimates(startTick, endTick)) {
    let food = kit.food ?? 0;
    let fuel = kit.fuel ?? 0;
    for (let index = 0; index < EXODUS.FIRST_YEAR_MONTHS; index += 1) {
      const month = index + 1;
      const harvest = harvestDay !== null && Math.ceil(harvestDay / MONTH) === month;
      const before = harvest ? harvestDay - index * MONTH : MONTH;
      const firstMeals = Math.min(before * dailyFood, food);
      food -= firstMeals;
      if (harvest) food += crop;
      const laterMeals = Math.min((MONTH - before) * dailyFood, food);
      food -= laterMeals;
      if (firstMeals + laterMeals + 1e-9 < MONTH * dailyFood && people.some((person) =>
        firstYearLoss(sim.seed, tick, month, person.id, 'starvation', EXODUS.STARVATION_DEATH_RATE))) continue departure;
      if (cold[index]) {
        if (fuel + 1e-9 < heating && people.some((person) =>
          firstYearLoss(sim.seed, tick, month, person.id, 'cold', EXODUS.COLD_DEATH_RATE))) continue departure;
        fuel = Math.max(0, fuel - heating);
      }
    }
    return tick;
  }
  return null;
}
