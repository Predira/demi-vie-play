import { CELL, EXCAVATION, SHAPES, STRUCTURE } from '../data/balance.js';
import { LININGS, SUPPORT_PROPS } from '../data/linings.js';
import { MATERIAL } from '../data/materials.js';
import { validateExcavation } from './excavation.js';
import { digLiningAvailable, digWaitingAccess } from './jobs.js';
import { navigationComponent } from './nav.js';
import { spendableAmount } from './resources.js';
import { estimateGeologistRisk, evaluateExcavation, evaluateProspect } from './structure.js';
import { structuralRevision } from './structureCache.js';

const unfinished = (room) => room.state === 'planned' || room.state === 'digging';
const constructionOrders = (sim) => sim.jobs.filter(job => job.status !== 'done'
  && (job.type === 'support' || job.type === 'lining'));

// Only a design projection. Keep excavations, geology and the clock of the
// live simulation untouched. Assume all marked excavations are dug in order,
// and all ordered props and linings have been installed. Do not trigger finds,
// change visibility, reserve resources, move a worker or consume random draws.
function finishDrawing(world, room) {
  const dug = new Set(room.dugCells);
  const voids = new Set(room.claimedVoid);
  const cut = room.cutRock || !dug.size ? { ...room.cutRock } : null;
  for (const index of room.cells) {
    if (dug.has(index)) continue;
    if (world.states[index] === CELL.EMPTY) {
      if (world.cellExcavation[index] === -1) voids.add(index);
    } else if (cut && world.materials[index] !== MATERIAL.AIR) cut[index] = world.materials[index];
    world.materials[index] = MATERIAL.AIR;
    world.states[index] = CELL.EMPTY;
    world.cellExcavation[index] = room.id;
    dug.add(index);
  }
  room.dugCells = [...dug].sort((a, b) => a - b);
  room.claimedVoid = [...voids].sort((a, b) => a - b);
  if (cut) room.cutRock = cut;
  room.state = 'dug';
}

function orderedSupports(room, jobs) {
  const supports = [...(room.supports ?? [])];
  let lining = room.lining;
  for (const job of jobs) {
    if (job.excavationId !== room.id) continue;
    if (job.type === 'lining') lining = job.lining;
    if (job.type === 'support') supports.push({ x: job.x, material: job.material });
  }
  return { supports, lining };
}

// Cache one drawing context and one selected site, never one world per
// pointer position. A new cell, cancellation, support order or broken prop
// invalidates the appropriate context.
const plans = new WeakMap();

function futureSite(sim, jobs, excludeId) {
  if (!sim.excavations.some(room => room.id !== excludeId && unfinished(room))
    && !jobs.some(job => job.excavationId !== excludeId)) return sim;
  const revision = structuralRevision(sim);
  const signature = jobs.map(job => [job.excavationId, job.type, job.x, job.material, job.lining].join('/')).join('|');
  let contexts = plans.get(revision);
  if (!contexts) {
    contexts = {};
    plans.set(revision, contexts);
  }
  const key = excludeId == null ? 'drawing' : 'selection';
  const cached = contexts[key];
  if (cached?.signature === signature && cached.excludeId === excludeId) return cached.future;
  const world = Object.assign(Object.create(sim.world), {
    states: sim.world.states.slice(),
    materials: sim.world.materials.slice(),
    cellExcavation: sim.world.cellExcavation.slice(),
  });
  const excavations = sim.excavations.map(source => {
    const room = { ...source };
    if (room.id === excludeId || room.state === 'collapsed') return room;
    if (unfinished(room)) finishDrawing(world, room);
    return Object.assign(room, orderedSupports(room, jobs));
  });
  const future = Object.assign(Object.create(sim), { world, excavations });
  contexts[key] = { signature, excludeId, future };
  return future;
}

// This is an access clue, not a path guarantee. Read only open cells the
// player can see, and distinguish an adjoining drawing from a real passage.
export function digAccess(sim, order) {
  const { world } = sim;
  const { x, y, w, h } = order;
  const reserve = sim.stocks.find(stock => stock.id === 'reserve');
  const home = reserve ? navigationComponent(sim, reserve.x, reserve.y) : -1;
  const reaches = (xx, yy) => world.inBounds(xx, yy) && world.isVisible(xx, yy)
    && world.isEmpty(xx, yy) && home >= 0 && navigationComponent(sim, xx, yy) === home;
  for (let xx = x; xx < x + w; xx += 1) {
    if (reaches(xx, y - 1) || reaches(xx, y + h)) return 'passage';
  }
  for (let yy = y; yy < y + h; yy += 1) {
    if (reaches(x - 1, yy) || reaches(x + w, yy)) return 'passage';
  }
  // An existing passage can also run through a shaft or gallery.
  if (order.kind === 'shaft' || order.kind === 'gallery') {
    for (let xx = x; xx < x + w; xx += 1) {
      for (let yy = y; yy < y + h; yy += 1) if (reaches(xx, yy)) return 'passage';
    }
  }
  const nextPlan = sim.excavations.some(room => room.id !== order.excavationId && unfinished(room)
    && ((room.x <= x + w && room.x + room.w >= x && room.y < y + h && room.y + room.h > y)
    || (room.y <= y + h && room.y + room.h >= y && room.x < x + w && room.x + room.w > x)));
  return nextPlan ? 'plan' : 'unlinked';
}

export function digLiningCost(order) {
  const length = order.kind === 'shaft' ? order.h : order.w;
  return Object.fromEntries(Object.entries(LININGS[order.lining]?.cost ?? {})
    .map(([resource, amount]) => [resource, amount * length]));
}

export function digFunding(sim, cost, included = []) {
  return Object.entries(cost).map(([resource, amount]) => {
    const available = spendableAmount(sim, resource);
    const committed = sim.jobs.reduce((sum, job) => sum + (job.status !== 'done' && !job.paid && !included.includes(job)
      ? job.cost?.[resource] ?? 0 : 0), 0);
    return { resource, amount, available, short: available < amount, shared: available < amount + committed };
  });
}

// Never label a variant safe if its improvement would leave a different room
// cracking. All numbers shown are recomputed by the regular structural model.
function holds(preview) {
  return preview.ok && preview.color === 'green' && !(preview.neighborRisk ?? []).some(risk => risk.color !== 'green');
}

function alternative(sim, future, order, preview, site, access) {
  if (holds(preview) || order.kind !== 'room') return {};
  const x = order.x + Math.floor(order.w / 2);
  const occupied = order.supports?.some(prop => (typeof prop === 'number' ? prop : prop.x) === x);
  let withSupport = null;
  let solution = null;
  if (!occupied) {
    const post = { x, y: order.y + order.h - 1, material: 'wood' };
    const braced = evaluateProspect(future, { ...order, supports: [...(order.supports ?? []), post] }, { complete: true });
    if (holds(braced)) {
      const cost = SUPPORT_PROPS.wood.cost;
      const total = site ? {} : digLiningCost(order);
      total.wood = (total.wood ?? 0) + cost.wood;
      if (digFunding(sim, total).every(line => !line.shared)) {
        withSupport = { x, ratio: braced.ratio, color: braced.color };
        solution = { type: 'support', x, material: 'wood', ratio: braced.ratio, cost };
      }
    }
  }
  // The roof profile can only change before ordering the dig.
  if (!site) {
    for (const shape of ['vault', 'round']) {
      if (SHAPES[shape].factor <= SHAPES[order.shape ?? 'flat'].factor) continue;
      const trial = evaluateProspect(future, { ...order, shape }, { complete: true });
      if (holds(trial)) {
        const extra = Math.round(100 * (SHAPES[shape].digFactor / SHAPES[order.shape ?? 'flat'].digFactor - 1));
        const roof = { type: 'shape', shape, ratio: trial.ratio, extra };
        return { withSupport, solution: solution ?? roof, roof };
      }
    }
    // Keep at least the same visible access. A shorter room cut off from
    // the shelter would be a poor recommendation, even if it held.
    if (!solution && order.w > EXCAVATION.ROOM_MIN_W) {
      const w = Math.max(EXCAVATION.ROOM_MIN_W, Math.min(order.w - 1, Math.floor(preview.maxSpan * STRUCTURE.STABLE_RATIO)));
      for (const left of [order.x, order.x + order.w - w]) {
        const candidate = { ...order, x: left, w };
        const contact = digAccess(sim, candidate);
        if (access === 'passage' && contact !== access || access === 'plan' && contact === 'unlinked') continue;
        const trial = evaluateProspect(future, candidate, { complete: true });
        if (!holds(trial)) continue;
        solution = { type: 'narrow', w, edge: left === order.x ? 'left' : 'right', ratio: trial.ratio };
        break;
      }
    }
  }
  return { withSupport, solution };
}

// Do not identify rock types or an aquifer by probing the black map.
export function knownGround(world, { x, y, w, h }) {
  for (let xx = x - 1; xx <= x + w; xx += 1) {
    for (let yy = y - 2; yy <= y + h; yy += 1) {
      if (world.inBounds(xx, yy) && !world.isVisible(xx, yy)) return false;
    }
  }
  return true;
}

// A discovered cavern can extend a live excavation beyond its original
// rectangle or open cells belonging to another plan. In that case the
// drawing would no longer be legal as a *new* order. Read the actual set
// of cells assigned to the dig, including any newly revealed openings.
function openedSite(sim, jobs, site, without) {
  const completed = futureSite(sim, jobs);
  const stress = evaluateExcavation(completed, completed.excavation(site.id));
  const neighborRisk = [];
  for (const other of completed.excavations) {
    if (other.id === site.id || other.state === 'collapsed') continue;
    const before = evaluateExcavation(without, without.excavation(other.id)).ratio;
    const after = evaluateExcavation(completed, other);
    if (before === after.ratio || Math.abs(before - after.ratio) <= 1e-9) continue;
    neighborRisk.push({ id: other.id, ratio: Number(after.ratio.toFixed(2)), color: after.color });
  }
  return { ...stress, ok: true, neighborRisk, geologist: estimateGeologistRisk(sim, stress.ratio, stress.material) };
}

function digForecast(sim, request, site = null) {
  const placement = validateExcavation(sim, request);
  if (!placement.ok && !site) return { ...evaluateProspect(sim, request), order: request };
  const jobs = constructionOrders(sim);
  const order = { ...request, ...(site ? orderedSupports(site, jobs) : placement.trimmed) };
  const future = futureSite(sim, jobs, site?.id);
  const rectangular = evaluateProspect(future, order, { complete: true });
  const opened = site && (!placement.ok || !rectangular.ok || rectangular.trimmed || site.cells.length !== site.w * site.h);
  const combined = future !== sim && (Boolean(opened) || rectangular.ok && !rectangular.trimmed);
  const preview = opened ? openedSite(sim, jobs, site, future)
    : future === sim || combined ? rectangular : evaluateProspect(sim, order, { complete: true });
  const fundingCheck = site ? { ok: true } : digLiningAvailable(sim, order);
  const ownJobs = site ? jobs.filter(job => job.excavationId === site.id) : [];
  const budget = site ? ownJobs.filter(job => !job.paid)
    .reduce((cost, job) => {
      for (const [resource, amount] of Object.entries(job.cost ?? {})) cost[resource] = (cost[resource] ?? 0) + amount;
      return cost;
    }, {}) : digLiningCost(order);
  const costs = digFunding(sim, budget, ownJobs);
  const access = digAccess(sim, order);
  const before = !opened && fundingCheck.ok && preview.ok && (ownJobs.length || !site && order.lining && order.lining !== 'none')
    ? evaluateProspect(combined ? future : sim, { ...order, supports: site?.supports ?? [], lining: site?.lining ?? 'none' },
      { complete: true, neighbors: false }) : null;
  const variants = !opened && fundingCheck.ok && preview.ok && (combined || future === sim)
    ? alternative(sim, future, order, preview, site, access) : {};
  return {
    ...preview, ...variants, order, costs, access, combined, admissionError: fundingCheck.error,
    trimmed: site ? undefined : placement.trimmed,
    knownGround: knownGround(sim.world, order),
    pending: ownJobs.map(job => job.type),
    unbraced: before?.ok && before.color !== preview.color && before.ratio > preview.ratio
      ? { ratio: before.ratio, color: before.color } : null,
    partial: future !== sim && !combined,
  };
}

// Treat the completed view as read-only. Shoring studies clone only the
// rooms they modify and reuse this geometry for every possible placement.
export function completedSite(sim) {
  return futureSite(sim, constructionOrders(sim));
}

export function drawingForecast(sim, order) {
  return digForecast(sim, order);
}

export function siteForecast(sim, site) {
  if (!site || !unfinished(site) || !sim.world || !site.cells) return null;
  const { id, kind, x, y, w, h, shape } = site;
  const forecast = digForecast(sim, { type: 'dig', excavationId: id, kind, x, y, w, h, shape, rescue: site.rescueSourceId != null }, site);
  const active = sim.jobs.filter(job => job.type === 'dig' && job.excavationId === id && job.status === 'active').length;
  return {
    ...forecast, active, dug: site.dugCells.length, total: site.cells.length,
    waiting: digWaitingAccess(sim, site, 0),
  };
}

// Keep the warning when the selected shaft opens before its neighbouring
// rooms. The current pressure remains the primary reading on a finished site.
export function futureImpact(sim, room, current) {
  if (!sim.world || !room.cells || unfinished(room) || room.state === 'collapsed') return null;
  const future = futureSite(sim, constructionOrders(sim));
  if (future === sim) return null;
  const projected = evaluateExcavation(future, future.excavation(room.id));
  if (projected.color === current.color && (projected.color === 'green'
    || Math.abs(projected.ratio - current.ratio) < 0.005 || projected.ratio === current.ratio)) return null;
  return projected;
}
