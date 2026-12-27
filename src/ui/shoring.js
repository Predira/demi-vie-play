import { COATINGS, SHORING, SUPPORT_PROPS } from '../data/linings.js';
import { tr } from '../data/strings.fr.js';
import { shoringStudy, shoringResult, suggestShoring, shoringCost } from '../sim/shoring.js';
import { digLiningCost } from '../sim/v2Dig.js';
import { structuralRevision } from '../sim/structureCache.js';
import { paintShoring, shoringFrame } from '../render/shoring.js';
import { gameDialog, pauseForDialog } from './dialog.js';
import { formatNumber } from './tooltips.js';
import { excavationDisplayName } from './models.js';
import { savedProject } from './v2Dig.js';

const escape = text => String(text).replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const label = (key, values) => escape(tr(key, values));
const n = value => formatNumber(Math.round(value*100)/100);
const costText = cost => Object.entries(cost).map(([name,value])=>n(value)+' '+tr(name)).join(' · ');
const nameFor = (sim,id) => excavationDisplayName(sim.excavations,id);
const contains = (posts,{roomId,x}) => posts.some(p=>p.roomId===roomId && p.x===x);
const tone = color=>color==='green'?'v2DigGreen':color==='yellow'?'v2DigYellow':'v2DigRed';

export function studyButton(room) {
  if(!room || room.state==='collapsed')return '';
  return `<button type="button" class="wide shore-open" data-action="study" data-room="${room.id}"
    aria-haspopup="dialog">${label('shoreOpen')} <span aria-hidden="true">↗</span></button>`;
}

export function supportLabels(sim,room,{supportLining,coating,propMaterial}) {
  if (!room || room.state==='collapsed') return { status:label('noTarget') };
  const pending = sim.jobs?.filter(j=>j.excavationId===room.id && j.status!=='done') ?? [];
  const option = (type, choice, cost, action) => {
    if(pending.some(j=>j.type===type && j[type]===choice)) return tr('shoreOrderPlaced',{name:tr(choice)});
    if (room[type]===choice && !pending.some(j=>j.type===type)) return tr('shoreInstalled',{name:tr(choice)});
    const amount=costText(cost);
    return tr(amount?'shoreOptionCost':'shoreOptionFree',{name:tr(action),cost:amount});
  };
  const length = room.kind==='shaft' ? room.h : room.w;
  const price = Object.fromEntries(Object.entries(COATINGS[coating]?.cost ?? {}).map(([k,v])=>[k,v*length]));
  const status = label('shoreSelected',{room:nameFor(sim,room.id)});
  const liningCost = digLiningCost({...room,lining:supportLining});
  return {
    status,
    lining: option('lining',supportLining,liningCost,'reinforce'),
    coating: option('coating',coating,price,'applyCoating'),
    prop: tr('shoreCostProp',{cost:costText(SUPPORT_PROPS[propMaterial].cost)}),
  };
}

function rows(sim,study,trial) {
  return study.rooms.map((room,i)=>{
    const a=study.before[i],b=trial.after[i];
    const project=savedProject(sim.excavation(room.id))?.roomType;
    const name=escape(nameFor(sim,room.id));
    const title=project ? name+' · '+label(project) : name;
    return `<tr${room.id===study.roomId?' class="chosen"':''}>
      <th scope="row">${title}</th>
      <td class="shore-${a.color}">${n(a.ratio)}</td>
      <td class="shore-${b.color}"><b>${n(b.ratio)}</b></td>
      <td class="shore-${b.color}">${label(tone(b.color))}</td>
    </tr>`;
  }).join('');
}

function columnButton(sim,study,posts,frame,mark,index) {
  const {roomId,x}=mark;
  const {y,step,width,height}=frame;
  const room=study.model.excavation(roomId);
  const title=label('shoreSlot',{column:x,room:nameFor(sim,roomId)});
  const pressed=contains(posts,mark);
  const top=y(room.y), bottom=y(room.y+room.h);
  return `<button type="button" data-shore="mark" data-column="${index}" title="${title}" aria-label="${title}"
    aria-pressed="${pressed}" style="top:${100*top/height}%;left:${100*frame.x(x)/width}%;width:${100*step/width}%;height:${100*(bottom-top)/height}%">
    <span>${x}</span></button>`;
}

export function shoringHtml(sim,{study,posts,material,message},trial=shoringResult(study,posts),frame=shoringFrame(study)) {
  const {costs,damp,available}=shoringCost(sim,posts,material);
  const cost=costs.map(c=>label('shoreCost',{cost:costText({[c.resource]:c.amount}),stock:n(c.available)})).join(' · ');
  const notify=message || (!study.columns.length?'shoreNoPosts':!posts.length?'shoreNone':null);
  const propOptions=Object.keys(SUPPORT_PROPS).map(id=>
    `<option value="${id}" ${material===id?'selected':''}>${label(id)}</option>`).join('');
  return `<header>
    <div><small>${escape(nameFor(sim,study.roomId))}</small><h2 id="shore-title">${label('shoreTitle')}</h2></div>
    <button type="button" data-shore="close" autofocus aria-label="${label('close')}">×</button>
  </header>
  <div class="shore-body">
    <p id="shore-help">${label('shoreInstruction')} ${label('shoreDraw')}</p>
    <div class="shore-scroll">
      <div class="shore-model" style="min-width:${frame.width}px">
        <canvas aria-hidden="true"></canvas>
        ${study.columns.map((p,i)=>columnButton(sim,study,posts,frame,p,i)).join('')}
      </div>
    </div>
    <div class="shore-tools">
      <label>${label('propMaterial')} <select data-material>${propOptions}</select></label>
      <button type="button" data-shore="suggest">${label('shoreSuggest')}</button>
      <button type="button" data-shore="reset">${label('shoreReset')}</button>
    </div>
    <table><thead><tr>
      <th>${label('shoreLoad')}</th><th>${label('shoreInitial')}</th><th>${label('shoreTrial')}</th>
      <th>${label('shoreMax')} · ${n(trial.peak)}</th>
    </tr></thead><tbody>${rows(sim,study,trial)}</tbody></table>
    <div class="shore-notes" role="status">
      ${study.unknown?`<p>${label('v2DigKnown')}</p>`:''}
      ${notify?`<p class="shore-yellow">${label(notify)}</p>`:''}
      ${posts.length ? `<p>${label('shorePlanOnly')} ${damp?label('shoreDamp'):''}</p>
        ${trial.safe?'':`<p class="shore-yellow">${label('shoreStill')}</p>`}` : ''}
      ${posts.length && !available && !costs.some(c=>c.short)?`<p class="shore-yellow">${label('shoreSpending')}</p>`:''}
    </div>
  </div>
  <footer>
    <strong class="${available?'':'shore-red'}">${posts.length?cost:''}</strong>
    <button type="button" data-shore="apply" class="primary" ${posts.length && available?'':'disabled'}>
      ${label(posts.length>1?'shoreOrder':'shoreOne')}</button>
  </footer>`;
}

export class ShoringDialog {
  constructor(game) {
    this.game=game;
    this.el=gameDialog('shoring','shore-title',()=>this.dismiss());
    this.el.setAttribute('aria-describedby','shore-help');
    this.el.addEventListener('click',e=>{
      const button=e.target.closest('button[data-shore]');
      if(button) this.action(button.dataset.shore,Number(button.dataset.column));
    });
    this.el.addEventListener('change',e=>{
      if(!e.target.matches('[data-material]'))return;
      this.state.material=e.target.value;
      this.state.message=null;
      this.render('[data-material]');
    });
  }

  open(room,material) {
    const { game }=this;
    if(!room || this.el.open || game.sim.exodus?.result)return;
    const study=shoringStudy(game.sim,room.id);
    if(!study)return;
    this.sim=game.sim;
    this.revision=structuralRevision(this.sim);
    this.tick=this.sim.tick;
    this.finish=pauseForDialog(game);
    this.state={study,posts:suggestShoring(study),material:material ?? 'wood',message:null};
    this.render();
    this.el.showModal();
    this.el.scrollTop=0;
  }

  render(focus) {
    const prev=this.el.querySelector('.shore-scroll')?.scrollLeft ?? 0;
    const {study,posts}=this.state;
    const trial=shoringResult(study,posts), frame=shoringFrame(study);
    this.el.innerHTML=shoringHtml(this.sim,this.state,trial,frame);
    paintShoring(this.el.querySelector('canvas'),study,trial,frame);
    this.el.querySelector('.shore-scroll').scrollLeft=prev;
    if(focus)this.el.querySelector(focus)?.focus({preventScroll:true});
  }

  action(action,index) {
    if(action==='close')return this.dismiss();
    const {game,state}=this;
    const {study,posts,material}=state;
    state.message=null;
    if(action==='apply') {
      if(!posts.length)return;
      if(game.sim!==this.sim || this.sim.tick!==this.tick || this.revision!==structuralRevision(this.sim)){
        this.dismiss(false);
        game.ui.toast('v2DigPropStale');
        return;
      }
      const result=game.apply({type:'shoring',roomId:study.roomId,posts,material});
      if(!result.ok) {
        state.message=result.error;
        this.render('[data-shore="close"]');
        return;
      }
      game.ui.buildMenu.propMaterial=material;
      this.dismiss(false);
      game.setTool({type:'select'});
      game.ui.toast('shoreWaiting');
      return;
    }
    if(action==='mark') {
      const col=study.columns[index];
      if(!col)return;
      if(contains(posts,col))state.posts=posts.filter(p=>!contains([p],col));
      else if(posts.length===SHORING.MAX_POSTS)state.message='shoreFull';
      else state.posts=[...posts,col];
    }
    if(action==='reset')state.posts=[];
    if(action==='suggest'){
      state.posts=suggestShoring(study);
      if(!state.posts.length && study.before.some(r=>r.color!=='green'))state.message='shoreNoBetter';
    }
    this.render(action==='mark'?`[data-column="${index}"]`:`[data-shore="${action}"]`);
  }

  dismiss(resume=true) {
    if(!this.el.open)return;
    this.el.close();
    this.finish(resume);
    this.state=null;
    this.sim=this.revision=this.finish=null;
  }
}
