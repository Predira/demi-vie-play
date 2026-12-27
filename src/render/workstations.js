// Work props and the small step into a room are entirely presentational.
// A hauler's job points at the destination, even while picking up elsewhere.
// Always use the actual resource and the floor underfoot for that gesture.
export function workEquipment(sim, person, pose) {
  const job = sim?.jobs?.find(j => j.id === person.jobId) ?? person.heldWork;
  if (pose === 'loading') return { tool:'load', cargo:job?.resource };
  if (pose === 'medic') return { tool:'care' };
  if (pose === 'cook') return { tool:'meal' };
  if (!job || !['work','pump','farm'].includes(pose)) return null;
  const room = sim?.excavation?.(job.excavationId) ?? sim?.excavations?.find(r => r.id === job.excavationId);
  const type = room?.roomType ?? job.roomType;
  if (type === 'insectFarm') return { tool:'tray' };
  if (type === 'hydroponics') return { tool:'shoots' };
  if (['well','filterPlant','recycler','decon','pump','washroom','fishTank','algaeTank'].includes(type)) {
    return { tool:'sample' };
  }
  if (['lab','archive','school','mushroom','ratFarm'].includes(type) || job.type === 'research') {
    return { tool:'notes' };
  }
  return null;
}

function safeFloor(world, x, y, id) {
  const i = world.index(x,y);
  return world.cellExcavation[i] === id && world.isVisible(x,y)
    && world.isEmpty(x,y) && world.isEmpty(x,y-1) && !world.isEmpty(x,y+1)
    && world.water[i] < 12 && !world.water[world.index(x,y-1)];
}

// A producer often works at the door used by the porters. Keep the door
// clear by one pace on the *same* dry floor, never over a shaft, in another
// room or in front of a flooded cell. Leave ladders and machines alone.
export function stationStep(sim, person, options) {
  if (person.task !== 'working' || options.pose !== 'work' || options.tool === 'load'
      || ['repair','clear'].includes(options.workPose)) return null;
  const {world} = sim;
  if (!world?.cellExcavation || !world?.water || !sim.excavation || !world.isVisible || !world.isEmpty) return null;
  const x = Math.round(person.x), y = Math.round(person.y);
  const id = world.cellExcavation[world.index(x,y)], room = id >= 0 ? sim.excavation(id) : null;
  if (room?.kind !== 'room' || room.w < 3 || y !== room.y + room.h - 1
      || (x !== room.x && x !== room.x + room.w - 1)) return null;
  const job = sim.jobs?.find(j => j.id === person.jobId) ?? person.heldWork;
  if (job?.excavationId !== id || !['produce','research','cook','heal','treat'].includes(job.type)) return null;
  const facing = x === room.x ? 1 : -1;
  if (!safeFloor(world,x,y,id) || !safeFloor(world,x+facing,y,id)) return null;
  // A second operator, if present, must still be able to work beside the first.
  if (job.slot > 0) return null;
  return { facing, offset:facing*.97 };
}

// Keep only the people who actually need a place in the doorway.
export function doorwayGroup(sim, group) {
  if (group.length < 2 || !sim.world?.cellExcavation) return group;
  return group.filter(id => {
    const p = sim.colonists.find(person => person.id === id);
    return !p || p.task !== 'working' || !stationStep(sim,p,{pose:'work'});
  });
}

const offsets = new WeakMap();

// The render clock can move a person from the workbench to the door over
// the last minute of movement. A newly loaded game has no previous drawing.
// A fall, lift or ladder always gets its exact physical column.
export function workstationOffset(sim, person, target, alpha, motion, step) {
  const tick = sim.tick;
  let previous = offsets.get(person);
  if (!target && !previous) return 0;
  if (!Number.isFinite(tick)) return target;
  if (!previous || previous.tick !== tick) {
    if (!motion) return target;
    const adjacent = previous?.tick === tick - 1 && previous.y === person.y
      && Math.abs(previous.x-person.x) <= 1 && !step.leg && step.moving !== 'climb';
    const from = adjacent ? previous.to : target;
    if (!from && !target) {
      offsets.delete(person);
      return 0;
    }
    previous = {tick, from, to:target, y:person.y, x:person.x};
    offsets.set(person,previous);
  }
  if (previous.to !== target) return target;
  return previous.from + (target - previous.from) * alpha;
}
