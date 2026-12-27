import { CHALLENGES } from '../data/challenges.js';
import { STRUCTURE } from '../data/balance.js';
import { roomDefinition } from '../data/rooms.js';
import { tr } from '../data/strings.fr.js';
import { infirmary } from '../sim/colonists.js';
import { kitStatus } from '../sim/exodus.js';
import { resourceTotals } from '../sim/resources.js';
import { gameDialog, pauseForDialog } from './dialog.js';
import { calendarDate, residentHealth } from './models.js';
import { readShelf, shelfSummary, trialProfile, earnedTrials, earnTrial } from './shelterStore.js';
import { ExodusPlanner } from './v2Exodus.js';
import { locateInShelter } from './survey.js';
import { drawChallenge } from '../render/challenge.js';

const label = (key, values) => tr(key,values).replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;');
const date = item => label('date',calendarDate(item.tick));
const met = (amount, limit) => (amount ?? 0) + 1e-8 >= limit;
const test = (key, ok) => ({key,ok:Boolean(ok)});

// Read only existing game records. A trial never adjusts a single stock,
// job, clock, discovery, character or simulation rule to meet its objective.
export function challengeReport(sim, spec) {
  const end = sim.exodus?.result;
  // All four archives begin with the twelve founders, ids 0..11. A birth
  // or an arrival cannot undo the loss of one of those people.
  const founders = sim.colonists.filter(p=>p.id >= 0 && p.id < spec.people && p.health>0 && !p.dead);
  const alive = test('trialLiving',founders.length === spec.people);
  const sameSurvey = sim.seed === spec.seed && sim.tick >= spec.tick;
  let tasks, lost = Boolean(end);
  if (spec.id === 'plafond') {
    const rooms = spec.cells.map(id=>sim.excavation(id));
    const dug = rooms.every(r=>['dug','fitted','fitting'].includes(r?.state));
    const stable = dug && rooms.every(r=>r.stress?.ratio<=STRUCTURE.STABLE_RATIO && met(r.integrity,spec.integrity));
    tasks = [test('trialDug',dug),test('trialStable',stable),alive];
    lost ||= rooms.some(r=>!r || r.state==='collapsed') || !alive.ok;
  } else if (spec.id === 'recolte') {
    const farms = sim.excavations.filter(r=>r.state==='fitted' && !r.disabled && !r.evacuation &&
      roomDefinition(r.roomType)?.foodPerDay && met(r.production?.produced, spec.harvest + (r.id===spec.focus ? spec.previous : 0)));
    tasks = [test('trialBoth',farms.some(r=>r.id===spec.focus) && farms.some(r=>r.id!==spec.focus)),
      test('trialReserve',met(resourceTotals(sim).waterClean,spec.water)),alive];
    lost ||= !alive.ok || sim.excavation(spec.focus)?.state === 'collapsed';
  } else if (spec.id === 'infirmerie') {
    const recovered = alive.ok && founders.every(person => {
      const health = residentHealth(person,sim.tick);
      return !health.sick && !health.injured && met(person.health,spec.health);
    });
    tasks = [test('trialClinicOpen',infirmary(sim)),test('trialRecovery',recovered),alive];
    lost ||= !alive.ok;
  } else {
    const departed = end?.type==='exodus';
    tasks = [test('trialKit',kitStatus(sim).complete),test('trialDepart',departed),
      test('trialSurvived',departed && end.export?.projection?.living>=spec.people)];
  }
  const done = sameSurvey && tasks.every(t=>t.ok);
  return {tasks,done,failed:!done && (!sameSurvey || lost),count:tasks.filter(t=>t.ok).length};
}

export async function readChallenge(spec) {
  const response = await fetch(new URL('../../assets/parties/'+spec.file, import.meta.url), {mode:'same-origin'});
  if (!response.ok) throw new Error('trialMissing');
  const text = await response.text();
  const record = shelfSummary(text,'trial');
  if (record.seed!==String(spec.seed) || record.tick!==spec.tick || record.living!==spec.people) throw new Error('trialMissing');
  return text;
}

const art = spec => `<canvas width="536" height="232" data-trial-art="${spec.id}" aria-hidden="true"></canvas>`;
function panel(spec) {
  return `<article data-trial-card="${spec.id}">${art(spec)}<small>${label('trialBadge',spec)} · ${date(spec)}</small>
    <h3>${label(spec.title)}</h3><p>${label(spec.target)}</p>
    <a class="trial-start" href="?defi=${spec.id}" aria-label="${label('trialStart')} · ${label(spec.title)}">${label('trialStart')} <span>→</span></a>
  </article>`;
}

export class ChallengeBook {
  constructor(game) {
    this.game=game;
    this.active=trialProfile;
    this.loaded=false;
  }

  present(title,body,wide=false) {
    if (!this.el) {
      this.el=gameDialog('trial-book','trial-title',()=>this.dismiss());
      this.el.addEventListener('click',e=>{
        const action=e.target.closest('button[data-trial]')?.dataset.trial;
        if (action) this.action(action);
      });
    }
    const el = this.el;
    el.classList.toggle('trial-picker',wide);
    el.innerHTML=`<header><h2 id="trial-title">${title}</h2><button data-trial="close" aria-label="${label('close')}">×</button></header>${body}`;
    for (const canvas of el.querySelectorAll('canvas')) drawChallenge(canvas,canvas.dataset.trialArt);
    if (!el.open) el.showModal();
    el.scrollTop=0;
    el.querySelector('.trial-start')?.focus({preventScroll:true});
  }

  choose() {
    this.present(label('trialHeading'),`<p>${label('trialIntro')}</p><div class="trial-grid">${CHALLENGES.map(panel).join('')}</div>`,true);
    const grid=this.el.querySelector('.trial-grid');
    earnedTrials().then(marks=>{
      if(!grid.isConnected)return;
      for(const spec of CHALLENGES) {
        if(!marks.some(mark=>mark?.id===spec.id && mark.tick===spec.tick))continue;
        const card=grid.querySelector(`[data-trial-card="${spec.id}"]`);
        const badge=document.createElement('span');
        badge.className='trial-earned';
        badge.textContent='✓ '+tr('trialDone');
        card.append(badge);
        const link=card.querySelector('a');
        link.setAttribute('aria-label',link.getAttribute('aria-label')+' · '+tr('trialDone'));
      }
    }).catch(()=>{}); // Private browsing may disable persistence.
  }

  async boot() {
    if (!this.active) return;
    try {
      const [source] = await Promise.all([readChallenge(this.active),this.game.shelters.ready]);
      this.game.importSave(source,{protect:false});
      this.loaded=true;
      this.startDigest=this.game.sim.digest();
      this.spot();
      this.update();
      this.brief(true);
    } catch {
      this.present(label(this.active.title),`<p>${label('trialMissing')}</p>
        <a class="trial-start" href="./index.html">${label('trialReturn')}</a>`);
    }
  }

  spot() {
    const room = this.game.sim.excavation(this.active.focus);
    if (room && room.state!=='collapsed') locateInShelter(this.game,{...room,type:'excavation'});
    else this.game.ui.focusShelter();
  }

  update() {
    if (!this.active || !this.loaded) return;
    const {sim,ui} = this.game;
    const key = [sim.tick,!!sim.exodus?.result,!!sim.exodus?.preview].join('/');
    const control = ui.debugRoot?.querySelector('[data-trial-status]');
    if (this.last===sim && this.key===key && this.control===control) return;
    if (sim!==this.last) this.completed=false;
    const report=challengeReport(sim,this.active);
    const success=!this.completed && report.done;
    this.completed ||= report.done;
    this.key=key;
    this.last=sim;
    this.control=control;
    if (control) {
      control.textContent = this.completed ? '✓ '+tr('trialNow') : tr('trialNow')+' '+report.count+'/'+report.tasks.length;
      control.title = tr(this.active.title);
      control.classList.toggle('trial-win',this.completed);
    }
    if (success) this.mark=earnTrial(this.active).catch(()=>{});
    if (success && !sim.exodus?.result) {
      // A rush can skip several evenings without an agenda. Let the player
      // see what just succeeded before time moves on.
      if (this.game.speed>0) this.game.setSpeed(0);
      this.game.ui.toast?.('trialDone');
      this.game.saveLocal(false);
    }
  }

  brief(first=false) {
    if (!this.loaded) return;
    const {game,active:spec}=this;
    const report=challengeReport(game.sim,spec);
    if (!this.el?.open) this.finish=pauseForDialog(game);
    const last=first && game.shelters.recovery ? game.shelters.entries?.get('recovery') : null;
    const status = this.completed ? label('trialDone') : report.failed ? label('trialFailed') : label('trialBadge',spec);
    this.present(label(spec.title),`<div class="trial-hero">${art(spec)}<div>
      <small>${status} · ${date(game.sim)}</small><p>${label(spec.target)}</p></div></div>
      <ul>${report.tasks.map(t=>`<li class="${t.ok?'checked':''}"><span>${t.ok?'✓':'○'}</span>${label(t.key,spec)}</li>`).join('')}</ul>
      <details><summary>${label('trialHint')}</summary><p>${label(spec.hint)}</p></details>
      <p class="trial-note">${label(this.completed?'trialReady':'trialInPlay')}</p>
      <footer>
        ${last?`<button class="trial-start" data-trial="resume">${label('trialContinue')} · ${date(last)}</button>`:''}
        ${!report.failed && !this.completed ? `<button class="trial-start" data-trial="focus">${label(spec.action)}</button>`:''}
        <button data-trial="close">${label('trialStay')}</button>
        ${first?'':`<button data-trial="retry">${label('trialRetry')}</button>`}
        <button data-trial="exit">${label(first?'trialReturn':'trialSaveBack')}</button>
      </footer>`);
  }

  dismiss() {
    if (this.active && !this.loaded) { location.assign('./index.html'); return; }
    this.el.close();
    this.finish?.(false,this.control);
    this.finish=null;
  }

  async action(op) {
    if (this.busy) return;
    if (op==='close') return this.dismiss();
    if (op==='exit') return this.leave();
    if (op==='quit') { location.assign('./index.html'); return; }
    if (op==='retry') {
      this.present(label(this.active.title),`<p>${label('trialWarning')}</p>
        <footer><button data-trial="cancel">${label('trialCancel')}</button><button data-trial="again">${label('trialRetry')}</button></footer>`);
      return;
    }
    if (op==='cancel') return this.brief();
    if (op==='again') {
      await Promise.all([this.game.shelters.pending,this.mark]);
      location.reload();
      return;
    }
    if (op==='resume') {
      this.busy=true;
      try {
        const saved=await readShelf('recovery');
        if (!this.el.open) return;
        this.game.importSave(saved,{protect:false});
        this.dismiss();
        this.spot();
        this.update();
      } catch {
        this.dismiss();
        this.game.ui.toast('loadError');
      } finally { this.busy=false; }
      return;
    }
    if (op!=='focus') return;
    this.dismiss();
    const { ui,sim }=this.game;
    this.spot();
    if (this.active.id==='plafond') ui.buildMenu.openStudy(sim.excavation(this.active.focus),'metal');
    if (this.active.id==='infirmerie') ui.openSurvey('care');
    if (this.active.id==='exode') ui.m4Panels.openModal('planner',{planner:new ExodusPlanner(sim)},this.control);
  }

  endActions() {
    if (!this.active) return '';
    const won = this.completed || challengeReport(this.game.sim,this.active).done;
    return `<p class="trial-result">${label(this.active.title)} · ${label(won?'trialDone':'trialFailed')}</p>
      <button type="button" class="wide" data-m4-action="trialExit">${label('trialReturn')}</button>`;
  }

  async leave() {
    if (this.busy) return;
    this.busy=true;
    const {sim,shelters}=this.game;
    // Simply reading the mission must never overwrite a previous attempt.
    // On the ending screen keep the last *playable* save.
    if (this.loaded && !sim.exodus?.result && sim.digest()!==this.startDigest) {
      const ok=await shelters.rescue(sim.serialize(),false);
      if (!ok) {
        this.busy=false;
        this.present(label(this.active.title),`<p>${label('trialNoSave')}</p>
          <footer><button data-trial="close">${label('trialStay')}</button>
          <button data-trial="quit">${label('trialQuit')}</button></footer>`);
        return;
      }
    }
    await Promise.all([shelters.pending,this.mark]);
    location.assign('./index.html');
  }
}
