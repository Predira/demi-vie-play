import { CULTIVATION, TIME, WATER, WORK } from '../data/balance.js';
import { foodInputsPerDay, roomDefinition } from '../data/rooms.js';
import { researchEffect } from './research.js';
import { workBonus } from './works.js';

// A better filter is faster, not more economical. Keep the yield of a
// single batch separate from its cadence when spending filters and water.
export function roomYieldFactor(sim, room) {
  switch (room.roomType) {
    case 'hydroponics': return researchEffect(sim,'hydroponicsFactor',1) * (1 + workBonus(sim,room));
    case 'insectFarm': return 1 + workBonus(sim,room);
    case 'recycler': return researchEffect(sim,'recyclerFactor',1);
    case 'decon': return researchEffect(sim,'deconFactor',1);
    default: return 1;
  }
}

export function productionCadence(sim, room) {
  return room.roomType === 'filterPlant' ? 1 + workBonus(sim,room) : 1;
}

export function dailyOutputFactor(sim, room) {
  return roomYieldFactor(sim,room) * productionCadence(sim,room);
}

export function filterCapacity(sim) {
  return WATER.FILTER_UNITS_PER_FILTER * researchEffect(sim,'filterFactor',1);
}

export function mealIngredient(type) {
  return type==='kitchen'?'food':'meals';
}

// The number of cycles per day can change independently of the recipe.
// Only resources consumed by the next batch belong here, excluding bonuses.
export function batchInputs(sim, room) {
  const definition=roomDefinition(room.roomType);
  if (!definition) return {};
  const batch=value=>value*CULTIVATION.PRODUCTION_INTERVAL/TIME.TICKS_PER_DAY;
  if (definition.foodPerDay) {
    return Object.fromEntries(Object.entries(foodInputsPerDay(definition,room))
      .map(([key,perDay])=>[key,batch(perDay)]));
  }
  if (definition.mealsPerDay) {
    return { [mealIngredient(room.roomType)]:batch(definition.mealsPerDay)*WORK.FOOD_PER_MEAL };
  }
  if (definition.waterPerDay && definition.inputResource && definition.outputResource) {
    const amount=batch(definition.waterPerDay*roomYieldFactor(sim,room));
    const filters=room.roomType==='filterPlant' ? {filters:amount/filterCapacity(sim)} : {};
    return { [definition.inputResource]:amount,...filters };
  }
  return {};
}
