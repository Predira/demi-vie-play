import { ALERTS, CULTIVATION, TIME, WORK } from '../data/balance.js';
import { EXODUS } from '../data/surface.js';
import { ROOM_DEFS } from '../data/rooms.js';
import { RESERVE_FORECAST } from '../data/v2Reserves.js';
import { lawMultiplier } from './laws.js';
import { consumptionFactor } from './people.js';
import { foodSpoilageModel } from './rooms.js';

// Before M7 the hourly samples in a save could still contain the entire
// loading operation. Never rewrite a save to guess the old amount. Recognise
// only a complete, recently sealed kit with matching drops in *both* stores.
export function legacyKitOutlook(sim) {
  const kit = sim.exodus?.kit;
  const history = sim.reserveHistory;
  if (!kit || !history?.length || !(kit.food >= EXODUS.KIT_REQUIREMENTS.food)
      || !(kit.fuel >= EXODUS.KIT_REQUIREMENTS.fuel)) return null;
  const earliest = history[0];
  const elapsed = sim.tick - earliest.tick;
  if (elapsed < TIME.TICKS_PER_DAY || !sim.journal?.some(e =>
    e.code === 'eventKitReady' && e.tick >= earliest.tick && e.tick <= sim.tick)) return null;
  const keys = ['food', 'fuel'];
  const transferred = history.some((row, i) => i > 0 && keys.every(k =>
    Math.abs(history[i-1][k] - row[k] - kit[k]) <= RESERVE_FORECAST.LEGACY_TRANSFER_TOLERANCE * kit[k]));
  if (!transferred) return null;
  const corrected = {};
  for (const k of keys) {
    const amount = sim.reserves?.[k]?.amount;
    if (!Number.isFinite(amount)) return null;
    const rate = (earliest[k] - kit[k] - amount) * TIME.TICKS_PER_DAY / elapsed;
    corrected[k] = amount <= 0 ? 0 : rate > ALERTS.STOCK_EPSILON ? amount / rate : null;
  }
  return corrected;
}

export function openingReserveWindow(tick) {
  const start = TIME.START_HOUR * TIME.TICKS_PER_HOUR;
  return tick < start + RESERVE_FORECAST.OPENING_DAYS * TIME.TICKS_PER_DAY;
}

// Return null to keep the measured rate. Immediately after the last meal,
// a fractional remainder keeps spoiling. Extrapolating spoilage alone can
// show 199 days of food while everyone is starving.
export function foodOutlookDays(sim) {
  const amount = sim.reserves?.food?.amount;
  if (!sim.reserveHistory?.length || !Number.isFinite(amount)) return null;
  const ration = WORK.FOOD_PER_MEAL * lawMultiplier(sim, 'foodRation', 1);
  let minimum = Infinity;
  let demand = 0;
  for (const person of sim.colonists ?? []) {
    if (!(person.health > 0) || person.dead) continue;
    const portion = ration * consumptionFactor(person);
    minimum = Math.min(minimum, portion);
    demand += portion;
  }
  if (!demand) return null;
  if (amount <= 0) return 0;
  const canEat = sim.stocks.some((stock) => {
    if ((stock.resources.food ?? 0) < minimum
      && (stock.resources.meals ?? 0) < minimum * (1 - (stock.wasteReduction ?? 0))) return false;
    return sim.excavation?.(stock.excavationId)?.roomType !== 'exodusDepot';
  });
  if (!canEat) {
    const delivery = sim.colonists.some((person) => person.health > 0 && person.carrying?.amount >= minimum
      && ['food', 'meals'].includes(person.carrying.resource));
    return delivery ? null : 0;
  }

  // Early on the first 24 h can contain only part of a meal round. Use
  // one daily ration and proportional spoilage until normal readings take
  // over. Once meals, laws or crops change the diet, trust actual flows.
  if (!openingReserveWindow(sim.tick)
    || ration !== WORK.FOOD_PER_MEAL || sim.stocks.some((stock) => stock.resources.meals > 0)
    || sim.excavations.some((room) => room.state === 'fitted' && ROOM_DEFS[room.roomType]?.foodPerDay)) return null;
  const lossRate = foodSpoilageModel(sim).perDay / amount;
  return lossRate > 0 ? Math.log1p(amount * lossRate / demand) / lossRate : amount / demand;
}

// Keep the newest warning (including its focus and id) in chronological
// position. Never alter the original journal, red alerts or other resources.
export function groupWaterWarnings(entries) {
  const grouped = [];
  let previous = -1;
  for (const entry of entries) {
    if (entry.code === 'alertWaterRed') previous = -1;
    if (entry.code !== 'alertWaterYellow' || entry.level !== 'warning') {
      grouped.push(entry);
      continue;
    }
    const last = grouped[previous];
    const elapsed = entry.tick - last?.tick;
    if (elapsed >= 0 && elapsed <= RESERVE_FORECAST.WARNING_GROUP_DAYS * TIME.TICKS_PER_DAY) {
      grouped[previous] = null;
      grouped.push({ ...entry, waterWarningCount: (last.waterWarningCount ?? 1) + 1 });
    } else {
      grouped.push(entry);
    }
    previous = grouped.length - 1;
  }
  return grouped.filter(Boolean);
}

const FILTER_BATCH = ROOM_DEFS.filterPlant.waterPerDay * CULTIVATION.PRODUCTION_INTERVAL / TIME.TICKS_PER_DAY;

function suppliesDirtyWater(sim, model, station) {
  if (['inactive', 'disabled', 'broken'].includes(station.status)) return false;
  if (station.roomType === 'recycler') return station.active || station.status === 'noInput';
  if (station.roomType !== 'well' && station.roomType !== 'pump') return false;
  const room = sim.excavations.find((candidate) => candidate.id === station.id);
  // Flooded wells drain their own room even without a worker.
  if (room?.floodRatio > 0 && (station.roomType === 'well' || station.active)) return true;
  return station.roomType === 'well' && station.active
    && model.wells.some((well) => well.id === station.id && well.quality === 'dirty');
}

// If no source is replenishing the dirty stock, filtration cannot outlast
// the remaining whole batches, even with ample filters. Include deliveries.
function limitDirtySupply(sim, model) {
  if (!(model.filtrationRealPerDay > 0) || model.filtrationStopTick === model.tick
    || model.stations.some((station) => suppliesDirtyWater(sim, model, station))) return model;
  let stock = model.pendingWater.dirty;
  for (const person of sim.colonists ?? []) {
    if (person.health > 0 && person.carrying?.resource === 'waterDirty'
      && Number.isFinite(person.carrying.amount)) stock += person.carrying.amount;
  }
  const units = FILTER_BATCH * Math.floor((stock + RESERVE_FORECAST.BATCH_TOLERANCE) / FILTER_BATCH);
  const days = units / model.filtrationRealPerDay;
  if (model.filterDaysAtRealRate !== null && days >= model.filterDaysAtRealRate) return model;
  return {
    ...model,
    dirtySupplyUnits: units,
    dirtySupplyDays: days,
    filtrationStopTick: Math.ceil(model.tick + days * TIME.TICKS_PER_DAY),
  };
}

// Filters wear in fractions. Even if every remaining fraction in the
// shelter reaches one plant, there may not be enough for its next batch.
export function forecastFilterSupply(sim, model) {
  const affected = (station) => station.roomType === 'filterPlant'
    && ['active', 'noInput', 'noFilters', 'noWorkers'].includes(station.status);
  if (!model.stations.some(affected)) return model;
  if (model.filtersHeld + RESERVE_FORECAST.BATCH_TOLERANCE >= FILTER_BATCH / model.filterUnitsPerFilter) {
    return limitDirtySupply(sim, model);
  }
  return {
    ...model,
    cleanProductionPerDay: model.cleanProductionPerDay - model.filtrationPerDay,
    filtrationPerDay: 0,
    filtrationDaysAtCurrentRate: 0,
    filterDaysAtRealRate: 0,
    filtersEndTick: model.tick,
    filtrationStopTick: model.tick,
    filtrationStop: model.filtersHeld > ALERTS.STOCK_EPSILON ? 'insufficientFilters' : 'noFilters',
    stations: model.stations.map((station) => affected(station)
      ? { ...station, active: false, status: 'noFilters', productionPerDay: 0, cleanProductionPerDay: 0, filtrationPerDay: 0 }
      : station),
  };
}

// The panel already describes stopped equipment. Only suggest a missing
// link when it would help; a working alternative source needs no new well.
export function waterAdvice(model) {
  const none = { adviceKey: null, adviceParams: {} };
  if (model.filtrationStop === 'insufficientFilters') {
    return { adviceKey: 'v2WaterPlanFilters', adviceParams: { units: FILTER_BATCH } };
  }
  if (model.dirtySupplyUnits !== undefined) {
    return model.dirtySupplyUnits > 0
      ? { adviceKey: 'v2WaterLastStock', adviceParams: { units: model.dirtySupplyUnits } }
      : { adviceKey: 'v2WaterNeedsInput', adviceParams: { units: FILTER_BATCH } };
  }
  if (model.drinkingPerDay <= 0 || model.cleanNetPerDay >= 0) return none;
  const installed = model.stations.filter((station) => station.status !== 'inactive');
  const has = (type) => installed.some((station) => station.roomType === type);
  const wells = model.wells.filter((well) => installed.some((station) => station.id === well.id));
  if (wells.some((well) => well.quality === 'radioactive') && !wells.some((well) => well.quality === 'dirty')) {
    return has('decon') ? none : { adviceKey: 'v2WaterPlanDecon', adviceParams: {} };
  }
  if (has('filterPlant')) return has('well') ? none : { adviceKey: 'v2WaterPlanWell', adviceParams: {} };
  const { well, filterPlant } = ROOM_DEFS;
  if (has('well')) return { adviceKey: 'v2WaterPlanFilter', adviceParams: { power: filterPlant.powerKw } };
  return {
    adviceKey: 'v2WaterPlan',
    adviceParams: { width: Math.max(well.minW, filterPlant.minW), height: Math.max(well.minH, filterPlant.minH) },
  };
}
