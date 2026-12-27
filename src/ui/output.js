import { STRUCTURE, TIME } from '../data/balance.js';
import { RESERVE_FORECAST } from '../data/v2Reserves.js';
import { tr } from '../data/strings.fr.js';
import { batchInputs, filterCapacity } from '../sim/roomRates.js';
import { roomStock } from '../sim/resources.js';
import { outputResource, productionWindow } from '../sim/productionLog.js';
import { formatNumber } from './tooltips.js';

const escape = text => String(text).replace(/[&<>"']/g,c=>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const label=(key,values)=>escape(tr(key,values));
const reasons = {
  working:'outWorked', noWorkers:'outNoWorkers', noInput:'outNoInput', disabled:'outDisabled',
  flooded:'outFlood', noPower:'outNoPower', noAquifer:'outNoAquifer', noFilters:'outNoFilters', idle:'outIdle',
};
const num=n=>formatNumber(Math.round(n*1000)/1000);
function duration(ticks) {
  const h=Math.floor(ticks/TIME.TICKS_PER_HOUR);
  const m=ticks%TIME.TICKS_PER_HOUR;
  return h ? tr('outTime',{h,m:String(m).padStart(2,'0')}) : tr('outMinutes',{m});
}

export function productionText({code,values}) {
  const resource=values.resource?tr(values.resource):'';
  const value=formatNumber(values.value);
  return tr(code==='waterPerDay' && resource ? 'outWater' : code,{...values,resource,value});
}

export function supportReport(sim,room) {
  const installed=(room.supports??[]).map(post=>typeof post==='number'?{x:post}:post);
  const pending=(sim.jobs??[]).filter(job=>job.type==='support' && job.status!=='done' && job.excavationId===room.id)
    .map(job=>({x:job.x,material:job.material,ordered:true}));
  const posts=installed.concat(pending).sort((a,b)=>a.x-b.x);
  if (!posts.length) return '';
  const lines=posts.map(post=>{
    const weak=post.failed || post.solidity<=STRUCTURE.SUPPORT_ROT_WARNING;
    const status=post.ordered?tr('outPostOrdered'):post.failed||post.solidity===0?tr('outPostBroken')
      :post.solidity!=null && post.solidity<100 ? tr('outPostWear',{n:Math.floor(post.solidity)}):'';
    const material=post.material ?? post.type;
    return `<li class="${weak?'yellow':''}">${label('outPost',{column:post.x})}
      <b>${escape([material?tr(material):'',status].filter(Boolean).join(' · '))}</b></li>`;
  }).join('');
  return `<div class="out-report"><b>${label('outProps')}</b><ul>${lines}</ul></div>`;
}

function nextBatch(sim,room) {
  const entries=Object.entries(batchInputs(sim,room));
  if(!entries.length || !sim.stocks)return '';
  const store=roomStock(sim,room)?.resources??{};
  const lines=entries.map(([key,required])=>{
    const amount=store[key]??0;
    const filter=key==='filters';
    const units=filter?filterCapacity(sim):1;
    const missing=amount+RESERVE_FORECAST.BATCH_TOLERANCE<required;
    const short=missing&&filter&&amount>0?label('outFilterShort'):'';
    const title=filter?'outFilterUnits':key;
    return `<li class="${missing?'yellow':''}"><span>${label(title)}</span>
      <b>${num(amount*units)} / ${num(required*units)}</b></li>${short?`<li class="yellow">${short}</li>`:''}`;
  }).join('');
  return `<div class="out-report"><b>${label('outBuffer')}</b><ul>${lines}</ul></div>`;
}

export function outputReport(sim,room,definition) {
  if(!outputResource(definition))return '';
  const log=productionWindow(sim,room);
  const batch=nextBatch(sim,room);
  if(!log) return `<p class="out-note">${label('outWait')}</p>${batch}`;
  const header=log.elapsed===TIME.TICKS_PER_DAY ? label('outDay') : label('outHourly',{time:duration(log.elapsed)});
  const bars=log.hours.map(h=>`<i class="${!h.length?'absent':h.produced>0?'delivered':''}"
      style="--minutes:${100*h.active/TIME.TICKS_PER_HOUR}%"></i>`).join('');
  const times=Object.entries(log.counts)
    .sort(([a,x],[b,y])=>a==='working'?-1:b==='working'?1:y-x)
    .map(([reason,n])=>`<li>${label(reasons[reason])}<strong>${escape(duration(n))}</strong></li>`).join('');
  return `<div class="out-report"><b>${header}</b>
    <div class="out-value">${label('outValue',{value:num(log.total),resource:tr(log.resource)})}</div>
    <div class="out-history" role="img" aria-label="${label('outGraph')}" title="${label('outGraph')}">${bars}</div>
    <ul>${times}</ul></div>${batch}`;
}

export function capacityLabel(definition) {
  return outputResource(definition)
    ? `<p class="out-note"><b>${label('outCapacity')}</b><br>${label('outCapacityHint')}</p>`:'';
}
