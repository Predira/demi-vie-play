import { AFFLICTIONS, STRUCTURE, WORLD, TIME } from '../data/balance.js';
import { roomDefinition } from '../data/rooms.js';
import { tr } from '../data/strings.fr.js';
import { excavationAt, excavationOccupants } from '../sim/networks.js';
import { trappedSurvivors } from '../sim/collapseRescue.js';
import { roomRedDanger } from '../sim/evacuation.js';
import { infirmary } from '../sim/colonists.js';
import { infirmaryHealerPresent } from '../sim/afflictions.js';
import { spendableAmount } from '../sim/resources.js';
import { calendarDate, patientCountLabel, effectiveRoomType, excavationDisplayName, residentTask, residentHealth, careCounts } from './models.js';
import { savedProject } from './v2Dig.js';

const tags = {
  flood:'surveyWater', air:'surveyOxygen', cold:'surveyCold', heat:'surveyHeat',
  water:'surveyWaterPocket', smoke:'surveyFire', methane:'surveyGas',
};
const depthAt = y => Math.max(0, Math.floor(y - WORLD.SURFACE_Y));
const depthName = y => depthAt(y) ? tr('surveyDepth',{depth:depthAt(y)}) : tr('surveyDry');
const percent = n => Math.max(0,Math.min(100,Math.floor(n)));
const fold = text => String(text).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();

function localCondition(sim,room) {
  const hazards = sim.m5?.hazards?.alertLevels;
  if (trappedSurvivors(sim,room).length) return {level:2,issues:[tr('surveyRescue')]};
  if (room.state==='collapsed') return {level:0,issues:[]};
  const issues=[];
  for(const [code,label] of Object.entries(tags)){
    const state=room.alertLevels?.[code] ?? room[code+'AlertLevel'] ?? hazards?.[code+':'+room.id];
    if(state==='warning'||state==='danger'||(code==='flood' && room.flooded)) issues.push(tr(label));
  }
  if (room.stress?.color==='yellow' || room.stress?.color==='red') issues.push(tr('surveyStructure'));
  if (room.machineBroken || room.integrity<=STRUCTURE.CRACK_INTEGRITY) issues.push(tr('surveyDamage'));
  if (room.powerShed) issues.push(tr('surveyPower'));
  if (room.colonyReachable===false) issues.push(tr('surveyIsolated'));
  if (room.evacuation) issues.push(tr('surveyEvacuated'));
  const urgent = roomRedDanger(sim,room);
  if (urgent && !issues.length) issues.push(tr('surveyStructure'));
  return {level:urgent?2:issues.length?1:0,issues};
}

function roomItem(sim,r) {
  const name=excavationDisplayName(sim.excavations,r);
  const plan=savedProject(r);
  const type=effectiveRoomType(r) ?? plan?.roomType;
  const definition=roomDefinition(type);
  const uses=[definition?.inputResource,definition?.outputResource,
    definition?.foodPerDay?'food':null,type==='filterPlant'?'filters':null]
    .filter(Boolean).map(key=>tr(key));
  const status=localCondition(sim,r);
  const people=excavationOccupants(sim,r.id);
  const planned=r.state==='planned'||r.state==='digging';
  const label=plan ? name+' · '+tr(plan.roomType) : name;
  const details=[planned||r.state==='collapsed'?tr(r.state):tr('surveyIntegrity',{n:percent(r.integrity)}),
    tr('surveyCount',{n:people.length})];
  const patients=patientCountLabel(sim,r);
  if (patients) details.push(patients);
  if (r.disabled && !r.machineBroken) details.push(tr('roomDisabled'));
  return {
    key:'r'+r.id, id:r.id, type:'excavation', name:label,
    index:fold([label,tr(r.kind),tr(r.state),...uses,...status.issues,...people.map(p=>p.name),
      depthName(r.y),...details].join(' ')),
    x:r.x,y:r.y,w:r.w,h:r.h,kind:r.kind,planned,rubble:r.state==='collapsed',
    depth:depthName(r.y),patients,details:details.join(' · '),...status,
  };
}

function currentConditions(person,state) {
  const conditions = new Map();
  for(const entry of [...(person.diseases??[]),...(person.injuries??[])]) {
    const key = typeof entry==='string' ? entry : entry.code ?? entry.type ?? entry.key;
    if(key)conditions.set(key,(conditions.get(key)??0)+1);
  }
  const lines=Array.from(conditions,([key,count])=>count===1?tr(key):tr('surveyIssueCount',{name:tr(key),count}));
  if(state.injured && !person.injuries?.length)lines.push(tr('surveyInjury'));
  if(!lines.length && state.weakened)lines.push(tr('surveyWeakened'));
  if(state.dose.status!=='healthy')lines.push(tr(state.dose.labelKey));
  return lines;
}

function residentItem(sim,p,rooms) {
  const target=excavationAt(sim,p.x,p.y);
  const place=target && rooms.get(target.id);
  const task=residentTask(sim,p);
  const issues=[];
  if(p.trappedIn!=null || p.isolatedByCollapse!=null) issues.push(tr('surveyRescue'));
  if(p.suddenImmersion) issues.push(tr('surveyWater'));
  const health=residentHealth(p,sim.tick);
  const urgent=!!issues.length || health.dose.status==='acute';
  if(p.strandedWarned)issues.push(tr('surveyStranded'));
  issues.push(...currentConditions(p,health));
  const location=place?.name ?? (p.surfaceCrewId!=null ? tr('surveySurface') : depthName(p.y));
  const details=[task,...(task.includes(location)?[]:[location]),tr('surveyHealth',{n:percent(p.health)})];
  return {
    key:'p'+p.id,id:p.id,type:'colonist',name:p.name,details:details.join(' · '),
    x:p.x,y:p.y,w:1,h:1,depth:depthName(p.y), health,
    level:urgent?2:issues.length?1:0,issues,
    index:fold([p.name,...details,...issues,depthName(p.y)].join(' ')),
  };
}

const topFirst = (a,b) => a.y-b.y || a.x-b.x || a.id-b.id;
const two = n => String(n).padStart(2,'0');

// A snapshot of places already drawn or found. Do not query undiscovered
// cells, natural cavities, points of interest or the geology below them.
export function surveyModel(sim) {
  const rooms = sim.excavations.map(r=>roomItem(sim,r)).sort(topFirst);
  const lookup = new Map(rooms.map(item=>[item.id,item]));
  const people = sim.colonists.filter(p=>p.health>0 && !p.dead && Number.isFinite(p.x+p.y))
    .map(p=>residentItem(sim,p,lookup)).sort(topFirst);
  const all=rooms.concat(people);
  const watch=all.filter(item=>item.level).sort((a,b)=>b.level-a.level||topFirst(a,b));
  const minute=sim.tick%TIME.TICKS_PER_DAY;
  const time=two(Math.floor(minute/TIME.TICKS_PER_HOUR))+':'+two(minute%TIME.TICKS_PER_HOUR);
  const depth=Math.max(0,...all.map(item=>depthAt(item.y+item.h)));
  const title=tr('surveyTime',{...calendarDate(sim.tick),time});
  const care=people.filter(p=>p.health.watch)
    .sort((a,b)=>b.level-a.level || Number(b.health.sick)-Number(a.health.sick) || topFirst(a,b))
    .map(p=>({...p,details:p.details+' · '+tr('surveyDose',{dose:Number(p.health.dose.dose.toFixed(1))})}));
  const clinic=infirmary(sim);
  const planned=sim.excavations.find(room=>room.state!=='collapsed' &&
    (room.roomType==='infirmary' || savedProject(room)?.roomType==='infirmary'));
  const meds=spendableAmount(sim,'meds');
  const careInfo={...careCounts(sim),meds:Math.floor(meds),hasMeds:meds>=AFFLICTIONS.INFIRMARY_MEDS_PER_CURE,
    roomId:clinic?.id ?? planned?.id, working:Boolean(clinic), staffed:infirmaryHealerPresent(sim,clinic)};
  return {rooms,people,watch,all,depth,title,care,careInfo};
}

export function surveyFind(snapshot,tab,query) {
  const items=snapshot[tab];
  const needle=fold(query);
  if (!needle) return items;
  const words=needle.split(/\s+/);
  return items.filter(item=>words.every(word=>item.index.includes(word)));
}
