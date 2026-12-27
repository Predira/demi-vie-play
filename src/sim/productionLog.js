import { TIME } from '../data/balance.js';
import { roomDefinition } from '../data/rooms.js';

// Observation is optional, local to the current session and read-only with
// respect to gameplay. The headless simulation, saves and RNG stay identical.
// A minute is recorded even at maximum speed, independent of frame rate.
const sessions = new WeakMap();
const DAY = TIME.TICKS_PER_DAY;
const HOUR = TIME.TICKS_PER_HOUR;
const statuses = ['working','noWorkers','noInput','disabled','flooded','noPower','noAquifer','noFilters','idle'];
const codes = Object.fromEntries(statuses.map((status,i)=>[status,i]));
codes.producing = codes.working;

export function observeProduction(sim) {
  if (!sessions.has(sim)) sessions.set(sim,new WeakMap());
}

export function productionObserver(sim) {
  return sessions.get(sim);
}

export function outputResource(definition) {
  if (definition?.foodPerDay) return 'food';
  if (definition?.mealsPerDay) return 'meals';
  if (definition?.greyWaterPerPersonDay) return 'waterGrey';
  return definition?.waterPerDay && definition?.outputResource || null;
}

export function recordProduction(observer, tick, room, before) {
  const {production}=room;
  if (!production) return;
  let log=observer.get(room);
  if (!log || log.type!==room.roomType || tick!==log.last+1) {
    log={type:room.roomType,last:tick-1,length:0,
      status:new Uint8Array(DAY), output:new Float64Array(DAY)};
    observer.set(room,log);
  }
  const i=tick % DAY;
  log.status[i]=codes[production.status] ?? codes.idle;
  log.output[i]=Math.max(0,(production.produced ?? 0)-before);
  log.last=tick;
  log.length=Math.min(DAY,log.length+1);
}

// The last column ends right now. Never extrapolate a newly fitted room's
// first hour over the rest of the day. A missing hour differs from an idle one.
export function productionWindow(sim,room) {
  const log=sessions.get(sim)?.get(room);
  const resource=outputResource(roomDefinition(room?.roomType));
  if (!log || log.last!==sim.tick || !resource || room.roomType!==log.type) return null;
  let total=0;
  const counts={}, hours=[];
  for(let offset=DAY;offset>0;offset-=HOUR) {
    const start=Math.min(log.length,offset);
    const length=Math.max(0,start-offset+HOUR);
    let active=0,produced=0;
    for(let i=0;i<length;i++){
      const index=(log.last-start+1+i)%DAY;
      const status=statuses[log.status[index]];
      counts[status]=(counts[status]??0)+1;
      if(status==='working')active++;
      produced+=log.output[index];
    }
    hours.push({length,active,produced});
    total+=produced;
  }
  return {resource,total,elapsed:log.length,counts,hours};
}
