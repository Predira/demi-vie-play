import { STRUCTURE, WATER, WORLD } from '../data/balance.js';
import { roomDefinition } from '../data/rooms.js';
import { WORK_RULES, workFor } from '../data/works.js';

export function workGeometryError(room, spec) {
  if (!WORK_RULES.shapes.includes(room.shape)) return 'workNeedVault';
  if (!(room.w >= spec.w && room.h >= spec.h)) return 'workNeedSpace';
  if (!(room.y - WORLD.SURFACE_Y >= spec.depth)) return 'workNeedDepth';
  return null;
}

// These conditions also apply after commissioning. A loss of power or
// widening the roof can suspend the upgrade, never the ordinary workshop.
export function workSiteError(room, spec) {
  if (!spec || !room || room.kind !== 'room' || room.state !== 'fitted'
      || room.roomType !== spec.roomType) return 'workNeedRoom';
  const geometry = workGeometryError(room, spec);
  if (geometry) return geometry;
  if (!Number.isFinite(room.stress?.ratio) || room.stress.ratio > STRUCTURE.STABLE_RATIO) return 'workNeedStable';
  if (room.evacuation) return 'workEvacuated';
  if (room.disabled || room.machineBroken || !(room.integrity > 0)) return 'workOffline';
  if ((room.floodRatio ?? 0) > WATER.FLOOD_UNUSABLE_RATIO) return 'workFlooded';
  if (roomDefinition(spec.roomType).powerKw > 0 && (!room.powered || room.powerShed)) return 'workUnpowered';
  return null;
}

export function commissionedWork(sim, room) {
  if (!sim.m6?.works || !room) return null;
  const spec = workFor(room.roomType);
  const assignment = spec && sim.m6.works[spec.group.id];
  return assignment && assignment.roomId === room.id && assignment.roomType === room.roomType ? assignment : null;
}

export function workBonus(sim, room) {
  if (!sim.m6?.works) return 0;
  const assignment = commissionedWork(sim, room);
  if (!assignment || !Number.isSafeInteger(assignment.readyTick) || sim.tick < assignment.readyTick) return 0;
  const spec = workFor(room.roomType);
  return workSiteError(room, spec) ? 0 : spec.bonus;
}

export function commissionWork(sim, order, demies) {
  const spec = workFor(order.roomType);
  if (!spec || sim.exodus?.result || !Number.isInteger(order.excavationId)) return { ok: false, error: 'workNeedRoom' };
  const group = spec.group;
  if (!(demies >= group.demie)) return { ok: false, error: 'workLocked' };
  const room = sim.excavation(order.excavationId);
  const error = workSiteError(room, spec);
  if (error) return { ok: false, error };
  const old = sim.m6?.works?.[group.id];
  if (old?.roomId === room.id && old.roomType === room.roomType) return { ok: false, error: 'workAlready' };
  // Stale double clicks must not dismiss a choice made in the meantime.
  if ((old?.roomId ?? null) !== (order.replacesId ?? null)) return { ok: false, error: 'workChanged' };
  const assignment = {
    roomId: room.id, roomType: room.roomType, readyTick: sim.tick + WORK_RULES.setupTicks,
  };
  sim.m6 ??= {};
  sim.m6.works ??= {};
  sim.m6.works[group.id] = assignment;
  sim.log('info', 'eventWorkAssigned', { roomType: room.roomType, id: room.id }, room);
  return { ok: true, assignment: { ...assignment } };
}
