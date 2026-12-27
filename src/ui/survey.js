import { tr } from '../data/strings.fr.js';
import { paintSurvey, surveyHit } from '../render/shelterMap.js';
import { gameDialog, pauseForDialog } from './dialog.js';
import { surveyModel, surveyFind } from './surveyModel.js';

const escape = text => String(text).replace(/[&<>"']/g,c=>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const label=(key,values)=>escape(tr(key,values));
const tabs={rooms:'surveyRooms',people:'surveyPeople',watch:'surveyWatch',care:'surveyCare'};

export function careHeader(info) {
  const availability=!info.working?'surveyCareMissing':info.staffed?'surveyCareReady':'surveyCareWaiting';
  const careTip=info.sick && (!info.staffed || !info.hasMeds)?'surveyCareMeds':'surveyCareRecover';
  return `<section class="care-summary">
    <dl class="care-counts">${[['surveyCareWounds',info.injured],['surveyCareSick',info.sick],['surveyCareHigh',info.high]]
      .map(([key,count])=>`<div><dt>${label(key,info)}</dt><dd>${count}</dd></div>`).join('')}</dl>
    <div><span>${label(availability)}<br>${label('surveyCareStock',{n:info.meds})}</span>
      <button type="button" data-care-clinic>${label(info.roomId!=null?'surveyCareFind':'surveyCareBuild')}</button></div>
    <small>${label(info.sick||info.injured?careTip:'surveyDoseExplain',info)}</small>
  </section>`;
}

export function surveyRows(items,tab,query) {
  if (!items.length) return `<p class="survey-empty">${label(query?'surveyUnavailable':tab==='watch'?'surveyQuiet':tab==='care'?'surveyCareTotal':'surveyUnavailable')}</p>`;
  return items.map(item=>`<button type="button" class="survey-row" data-locate="${item.key}"
    data-level="${item.level}" title="${label('surveyMove')}">
    <span class="survey-depth">${escape(item.depth)}</span>
    <span><b>${escape(item.name)}</b>
    <span class="survey-detail">${escape(item.details)}</span>
    ${item.issues.length?`<span class="survey-issues">${escape(item.issues.join(' · '))}</span>`:''}</span>
    <span aria-hidden="true">→</span>
  </button>`).join('');
}

export function surveyHtml(model) {
  return `<header>
    <div><small>${escape(model.title)}</small><h2 id="survey-title">${label('surveyTitle')}</h2></div>
    <button type="button" data-survey-close aria-label="${label('close')}">×</button>
  </header>
  <div class="survey-body">
    <div class="survey-figure">
      <div class="survey-ruler">${label('surveySpan',{depth:model.depth})}</div>
      <canvas aria-hidden="true"></canvas>
      <div class="survey-caption" data-survey-caption></div>
      <div class="survey-legend"><span>● ${label('surveyMarker')}</span><span>◇ ${label('surveyWatch')}</span>
      <span>┄ ${label('surveyViewport')}</span></div>
    </div>
    <div class="survey-directory">
      <div class="survey-tabs">${Object.entries(tabs).map(([id,key])=>
        `<button type="button" data-survey-tab="${id}" aria-pressed="false">${label(key)} <b></b></button>`).join('')}</div>
      <div class="survey-filter">
        <input autocomplete="off" type="text" data-survey-query autofocus aria-label="${label('surveySearch')}"
          placeholder="${label('surveySearchHint')}" aria-controls="survey-results">
        <button type="button" data-survey-clear aria-label="${label('surveyClear')}">×</button>
      </div>
      <div id="survey-results"></div>
    </div>
  </div>
  <footer id="survey-instructions" role="status"></footer>`;
}

// Selecting a place changes neither orders nor overlays. Dismissing without a
// selection returns to the original pace, including a run to the next evening.
export function locateInShelter(game,item) {
  const {camera,ui}=game;
  if (['research','surface','charter'].includes(ui.buildMenu.tab)) ui.buildMenu.setTab('dig');
  ui.m6Panels?.close?.();
  game.setTool({type:'select'});
  game.select({type:item.type,id:item.id});
  const person=item.type==='colonist';
  const zoom=person ? 2.25 : Math.max(.65,Math.min(2,
    camera.width*.53/camera.cellSize(1)/item.w,
    (camera.height-camera.hudHeight)*.72/camera.cellSize(1)/item.h));
  camera.targetZoom=zoom;
  camera.focus(item.x+item.w/2,item.y+item.h/2-camera.hudHeight/(2*camera.cellSize(zoom)));
  if(person) {
    camera.follow(item.id);
    camera.updateFollow?.(game.sim,game.selection);
    ui.selectionPanel?.refresh();
  }
  game.canvas.focus();
}

export class SurveyDialog {
  constructor(game) {
    this.game=game;
    this.el=gameDialog('shelter-survey','survey-title',()=>this.dismiss());
    this.el.setAttribute('aria-describedby','survey-instructions');
    this.el.addEventListener('click',e=>{
      const b=e.target.closest('button');
      if(!b)return;
      if(b.hasAttribute('data-survey-close'))return this.dismiss();
      if(b.hasAttribute('data-care-clinic')) {
        const target=this.snapshot.rooms.find(room=>room.id===this.snapshot.careInfo.roomId);
        if (target) return this.locate(target);
        const valid=this.game.sim===this.sim;
        this.dismiss(false);
        if (valid) this.game.ui.buildMenu.planFor('infirmary');
        return;
      }
      if(b.dataset.surveyTab) {
        this.tab=b.dataset.surveyTab;
        this.refresh();
      }
      if(b.hasAttribute('data-survey-clear')){
        this.input.value='';
        this.input.focus();
        this.refresh();
      }
      if(b.dataset.locate)this.locate(this.items.find(item=>item.key===b.dataset.locate));
    });
    this.el.addEventListener('keydown',e=>{
      if(e.target!==this.input||e.isComposing)return;
      if(e.key==='Enter'||e.key==='ArrowDown'){
        e.preventDefault();
        if(e.key==='Enter')this.locate(this.items[0]);
        else this.el.querySelector('[data-locate]')?.focus();
      }
    });
    this.el.addEventListener('input',()=>this.refresh());
    const fromRow=e=>{
      const b=e.target.closest('[data-locate]');
      if(b)this.select(this.items.find(item=>item.key===b.dataset.locate));
    };
    this.el.addEventListener('pointerover',fromRow);
    this.el.addEventListener('focusin',fromRow);
    this.observer=new ResizeObserver(()=>{ if(this.el.open)this.paint(); });
  }

  open(tab=null) {
    const {game}=this;
    const {ui,sim,m6Shell}=game;
    if(this.el.open || sim.exodus?.result || sim.veillee?.session || m6Shell?.titleVisible ||
        m6Shell?.pauseVisible || m6Shell?.optionsVisible || m6Shell?.opening ||
        ui.m4Panels?.modal || ui.m5Panels?.modal || ui.m6Panels?.modal || ui.tokenBoard?.opened)return;
    this.sim=sim;
    this.finish=pauseForDialog(game);
    this.snapshot=surveyModel(sim);
    this.tab=Object.hasOwn(tabs,tab)?tab:(game.selection?.type==='colonist'?'people':'rooms');
    const el=this.el;
    el.innerHTML=surveyHtml(this.snapshot);
    this.canvas=el.querySelector('canvas');
    this.input=el.querySelector('[data-survey-query]');
    const hit=event=>{
      const bounds=this.canvas.getBoundingClientRect();
      return surveyHit(this.frame,this.items,
        (event.clientX-bounds.left)*this.frame.width/bounds.width,
        (event.clientY-bounds.top)*this.frame.height/bounds.height);
    };
    this.canvas.addEventListener('pointermove',event=>{
      const item=hit(event);
      this.canvas.style.cursor=item?'pointer':'default';
      if(item)this.select(item,true);
    });
    this.canvas.addEventListener('click',event=>this.locate(hit(event)));
    el.showModal();
    el.scrollTop=0;
    this.refresh(game.selection);
    this.observer.observe(this.canvas);
  }

  refresh(initial=null) {
    const query=this.input.value;
    for(const b of this.el.querySelectorAll('[data-survey-tab]')) {
      const tab=b.dataset.surveyTab;
      const matches=surveyFind(this.snapshot,tab,query);
      b.setAttribute('aria-pressed',String(tab===this.tab));
      b.querySelector('b').textContent=matches.length;
      if(tab===this.tab)this.items=matches;
    }
    const list=this.el.querySelector('#survey-results');
    list.innerHTML=(this.tab==='care'?careHeader(this.snapshot.careInfo):'')+surveyRows(this.items,this.tab,query);
    list.scrollTop=0;
    this.el.querySelector('footer').textContent=tr(this.tab==='watch'?'surveyWatchHelp':
      this.tab==='care'?'surveyCareHelp':this.tab==='people'?'surveyInstructionsPeople':'surveyInstructions');
    const chosen=this.items.find(item=>item.type===initial?.type&&item.id===initial?.id);
    this.current=null;
    this.select(chosen??this.items[0],!!chosen);
  }

  select(item,scroll=false) {
    if(this.current===item)return;
    this.current=item;
    this.el.querySelector('.survey-row.current')?.classList.remove('current');
    const row=item && this.el.querySelector('[data-locate="'+item.key+'"]');
    row?.classList.add('current');
    if(scroll)row?.scrollIntoView({block:'nearest'});
    this.el.querySelector('[data-survey-caption]').textContent=item?item.name+' · '+item.depth:'';
    this.paint();
  }

  paint() {
    this.frame=paintSurvey(this.canvas,this.snapshot,this.game.camera,this.items,this.current);
  }

  locate(item) {
    if (!item) return;
    const valid=this.game.sim===this.sim;
    this.dismiss(false);
    if(valid)locateInShelter(this.game,item);
  }

  dismiss(resume=true) {
    if(!this.el.open)return;
    this.observer.disconnect();
    this.el.close();
    this.finish(resume);
    this.sim=this.snapshot=this.items=this.current=this.frame=this.finish=null;
  }
}
