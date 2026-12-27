import { SHORING, SUPPORT_PROPS } from '../data/linings.js';
import { STRUCTURE } from '../data/balance.js';
import { queueSupport, supportPlacement } from './jobs.js';
import { evaluateExcavation, woodRotsIn } from './structure.js';
import { completedSite, digFunding, knownGround } from './v2Dig.js';

const active = room => room && room.state !== 'collapsed';
const canBrace = room => room.kind === 'room' || room.kind === 'quarry';
const byPosition = (a,b) => a.x - b.x || a.y - b.y || a.id - b.id;
const read = (model,room) => {
  const {ratio,color,span,maxSpan} = evaluateExcavation(model,room);
  return { id:room.id, ratio, color, span, maxSpan };
};

// The diagram shows one storey. Grow it across walls that have been cut by
// planned halls, doors, galleries or shafts. Structural evaluation itself
// always sees the full model including rooms on other floors.
function adjacentRooms(model, selected) {
  const level = selected.kind === 'shaft' ? evaluateExcavation(model,selected) : selected;
  const top = level.y ?? selected.y;
  const bottom = top + (level.h ?? selected.h);
  const candidates = model.excavations.filter(r=>active(r) && r.y < bottom && top < r.y+r.h);
  const found = new Set([selected]);
  for (const a of found) {
    for (const b of candidates) {
      if (b.x > a.x+a.w || b.x+b.w < a.x || b.y >= a.y+a.h || b.y+b.h <= a.y) continue;
      found.add(b);
    }
  }
  return [...found].sort(byPosition);
}

export function shoringStudy(sim, roomId) {
  const model = completedSite(sim);
  const selected = model.excavation(roomId);
  if (!active(selected)) return null;
  const rooms = adjacentRooms(model,selected);
  const columns = [];
  for(const room of rooms) {
    if(!canBrace(room)) continue;
    const source = sim.excavation(room.id);
    for(let x=room.x; x<room.x+room.w; x++) {
      if (!supportPlacement(sim,source,x).ok) continue;
      columns.push({roomId:room.id,x});
    }
  }
  const before = rooms.map(r=>read(model,r));
  const unknown = rooms.some(r=>!knownGround(model.world,r));
  return { model, roomId, rooms, before, columns, unknown };
}

const same = (a,b) => a.roomId === b.roomId && a.x === b.x;
const matches = (study,posts) => Array.isArray(posts) && posts.length <= SHORING.MAX_POSTS
  && Array.from(posts).every((p,i)=> p && study.columns.some(c=>same(c,p)) && posts.findIndex(q=>same(q,p))===i);

function withPosts(study,posts) {
  const { model } = study;
  if (!posts.length) return model;
  const excavations = model.excavations.map(room=>{
    const added = posts.filter(p=>p.roomId===room.id);
    if (!added.length) return room;
    const supports = (room.supports ?? []).filter(post=>!added.some(p=>p.x===(post.x ?? post)));
    // All fresh props carry the same load. Durability depends on material
    // and is evaluated separately from this static installation preview.
    for(const {x} of added) supports.push({x,y:room.y+room.h-1});
    return {...room,supports};
  });
  return Object.assign(Object.create(model), {excavations});
}

function measure(study,posts) {
  const trial = withPosts(study,posts);
  const after = posts.length ? study.rooms.map(room=>read(trial,trial.excavation(room.id))) : study.before;
  const peak = Math.max(...after.map(r=>r.ratio));
  return { posts, after, peak, safe:peak <= STRUCTURE.STABLE_RATIO };
}

export function shoringResult(study,posts) {
  return study && matches(study,posts) ? measure(study,posts) : null;
}

// Prefer one post when it brings the entire illustrated level into the
// green. For wide complexes keep the best single placements and sample
// across the rest of the roof before examining pairs.
export function suggestShoring(study) {
  const initial = measure(study,[]);
  if (initial.safe || !study.columns.length) return [];
  const singles = study.columns.map(c=>measure(study,[c])).sort((a,b)=>a.peak-b.peak);
  if (singles[0].safe) {
    // At equal load, prefer the central prop already shown on the dig plan.
    const room=study.model.excavation(study.roomId);
    const x=room.x+Math.floor(room.w/2);
    return (singles.find(s=>s.peak===singles[0].peak && s.posts[0].roomId===room.id && s.posts[0].x===x)
      ?? singles[0]).posts;
  }
  const limit=SHORING.SEARCH_COLUMNS;
  let candidates=study.columns;
  if(candidates.length>limit) {
    const half=Math.floor(limit/2);
    const keep=new Set(singles.slice(0,half).map(s=>s.posts[0]));
    for(let i=0;i<limit-half;i++) keep.add(candidates[Math.round(i*(candidates.length-1)/(limit-half-1))]);
    candidates=candidates.filter(c=>keep.has(c));
  }
  let best=singles[0];
  for(let i=0;i<candidates.length;i++) {
    for(let j=i+1;j<candidates.length;j++){
      const trial=measure(study,[candidates[i],candidates[j]]);
      if(trial.peak<best.peak) best=trial;
    }
  }
  return best.peak<initial.peak ? best.posts : [];
}

export function shoringCost(sim,posts,material) {
  const unit=SUPPORT_PROPS[material].cost;
  const total=Object.fromEntries(Object.entries(unit).map(([key,q])=>[key,q*posts.length]));
  const costs=digFunding(sim,total);
  const damp=material==='wood' && posts.some(p=>{
    const room=sim.excavation(p.roomId);
    return room && (room.humid || room.flooded || knownGround(sim.world,room)) && woodRotsIn(sim,room);
  });
  return {costs,damp,available:costs.every(c=>!c.shared)};
}

// One confirmation creates normal support jobs. Validate the entire list and
// budget before queuing any one job, including after a load or cancellation.
export function orderShoring(sim,order) {
  const {posts,material,roomId}=order;
  if (typeof material!=='string' || !Object.hasOwn(SUPPORT_PROPS,material) || !Array.isArray(posts) || !posts.length
      || posts.length>SHORING.MAX_POSTS || !Number.isInteger(roomId)) return {ok:false,error:'invalidPlacement'};
  const study=shoringStudy(sim,roomId);
  if (!study || !matches(study,posts)) return {ok:false,error:'v2DigPropStale'};
  if (!shoringCost(sim,posts,material).available) return {ok:false,error:'noResources'};
  const jobs=posts.map(p=>queueSupport(sim,sim.excavation(p.roomId),p.x,material).job);
  return {ok:true,jobs};
}
