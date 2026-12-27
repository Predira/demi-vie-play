import { tr, getLanguage } from '../data/strings.fr.js';
import { TIME } from '../data/balance.js';
import { calendarDate } from './models.js';
import { gameDialog, pauseForDialog } from './dialog.js';
import { archiveIndex, localSave, trialProfile, MANUAL_SHELVES, preferLocal, readShelf, shelfSummary, writeShelf } from './shelterStore.js';

const escape = text => String(text).replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const label = (key, values) => escape(tr(key, values));
const titles = { previous:'shelterPrevious', recovery:trialProfile?'trialLocal':'shelterRecovery', local:'shelterAutomatic', live:'shelterLive' };
const two = n => String(n).padStart(2,'0');
const button = (op, slot, text, tone='') =>
  `<button type="button" class="${tone}" data-archive="${op}" data-slot="${slot}">${label(text)}</button>`;

function description(record) {
  if (record.invalid) return label('shelterInvalid');
  const minute = record.tick % TIME.TICKS_PER_DAY;
  const time = two(Math.floor(minute/TIME.TICKS_PER_HOUR))+':'+two(minute%TIME.TICKS_PER_HOUR);
  const date = label('date',calendarDate(record.tick));
  const population = record.finished ? label('shelterEnd') : label('shelterPeople',record);
  return `${date} · ${time} · ${population}`;
}

export function shelfRow(slot, record, {playing, confirmation, available}) {
  const personal = MANUAL_SHELVES.includes(slot);
  const title = personal ? label('shelterManual',{slot}) : label(titles[slot]);
  const seed = record && !record.invalid ? `<span>${label('shelterIndex',record)}</span>` : '';
  const stamp = record?.savedAt ? new Date(record.savedAt).toLocaleString(getLanguage(), {
    day:'numeric', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit',
  }) : '';
  const name = `<div class="archive-info">
    <strong>${title} ${seed}</strong>
    <div>${record ? description(record) : label('shelterEmpty')}</div>
    ${stamp ? `<small>${escape(stamp)}</small>` : ''}
  </div>`;
  const asking = confirmation?.slot === slot;
  const store = personal && playing && available;
  const ok = record && !record.invalid;
  const actions = (ok && slot !== 'live' ? button('open',slot,'shelterResume','primary') : '')
    + (ok ? button('export',slot,'shelterExport') : '')
    + (store ? button('write',slot,record?'shelterReplace':'shelterCopy',record?'':'primary') : '');
  const replace = confirmation?.op === 'write';
  const warning = asking ? `<div class="archive-check">
    <p>${label(replace?'shelterReplaceQuestion':'shelterLoadQuestion',{slot})}</p>
    <div class="archive-actions">${button('back',slot,'shelterBack')}
      ${button('confirm',slot,replace?'shelterReplaceNow':'shelterLoadNow','primary')}</div>
  </div>` : '';
  return `<section class="archive-line${personal?' personal':''}" data-shelf="${slot}">
    ${personal ? `<span class="archive-letter" aria-hidden="true">${slot}</span>` : ''}
    ${name}<div class="archive-actions">${asking?'':actions}</div>${warning}
  </section>`;
}

// Serialize transactions so returning to the title, starting another game
// and saving in rapid succession cannot finish in the opposite order.
export class ShelterBook {
  constructor(game) {
    this.game=game;
    this.available=false;
    this.recovery=false;
    this.pending=Promise.resolve();
    this.ready=this.run(async()=>{
      await this.refreshIndex();
      if (this.recovery) game.m6Shell?.refresh();
    }).catch(()=>{ this.available=false; });
  }

  run(task) {
    const next=this.pending.then(task);
    this.pending=next.catch(()=>{});
    return next;
  }

  async refreshIndex() {
    this.entries = new Map((await archiveIndex()).map(e=>[e.slot,e]));
    this.available=true;
    this.recovery=!!this.entries.get('recovery')?.preferred;
  }

  async read(slot) {
    return slot === 'live' ? this.live : readShelf(slot);
  }

  beforeSwitch(kind, next = null) {
    const game=this.game;
    const title=game.m6Shell?.titleVisible;
    if (title && this.keptOnQuit) { this.keptOnQuit=false; return; }
    if (!title && kind==='quit') this.keptOnQuit=true;
    // A title-screen game is a placeholder, never back it up.
    const raw=title ? null : game.sim.serialize();
    const local=title ? localSave() : null;
    this.run(async()=>{
      if (!this.available) return;
      const previous=title && this.recovery ? await readShelf('recovery') : raw ?? local;
      if (previous && previous !== next) await writeShelf('previous',previous);
    }).catch(()=>game.ui.toast?.('shelterNoPrevious'));
  }

  rescue(serialized, notify) {
    return this.run(async()=>{
      const first=!this.recovery;
      await writeShelf('recovery',serialized);
      this.available=this.recovery=true;
      if (trialProfile) {
        if (notify) this.game.ui.toast?.('eventSaved');
      } else if (notify || first) this.game.ui.toast?.('shelterEmergency');
      if (first) this.game.m6Shell?.refresh();
      return true;
    }).catch(()=>{ this.game.ui.toast?.('saveError'); return false; });
  }

  localSaved() {
    this.run(async()=>{
      if (!this.recovery) return;
      await preferLocal();
      this.recovery=false;
      this.game.m6Shell?.refresh();
    }).catch(()=>this.game.ui.toast?.('saveError'));
  }

  async loadLatest() {
    if (this.loading) return false;
    const { game } = this;
    const { sim, m6Shell:shell } = game;
    const fromTitle = Boolean(shell?.titleVisible);
    const current = () => game.sim === sim && game.m6Shell === shell && !this.el?.open
      && Boolean(shell?.titleVisible) === fromTitle && !shell?.opening && !shell?.creditsOpen
      && !shell?.optionsVisible && !shell?.pauseVisible;
    this.loading = true;
    try {
      // The title can be clicked before IndexedDB has reported which copy
      // is newest. Check the context again after *each* asynchronous read.
      await this.pending;
      if (!current()) return false;
      if (!this.recovery) return game.loadLocal();
      const raw = await this.read('recovery');
      if (!current()) return false;
      game.importSave(raw, { protect: !fromTitle });
      this.keptOnQuit = false;
      return true;
    } catch {
      if (current()) game.ui.toast?.('loadError');
      return false;
    } finally { this.loading = false; }
  }

  async open() {
    if (this.el?.open) return;
    if (!this.el) {
      this.el=gameDialog('shelter-book','archive-title',()=>this.dismiss());
      this.el.addEventListener('click',e=>{
        const target=e.target.closest('button[data-archive]');
        if (target) this.action(target.dataset.archive,target.dataset.slot);
      });
      this.el.addEventListener('change',e=>{
        const file=e.target.files?.[0];
        if (file) this.action('loadFile',null,file);
      });
    }
    this.playing=!this.game.m6Shell?.titleVisible;
    this.finish=pauseForDialog(this.game);
    this.confirmation=null;
    this.live=this.playing ? this.game.sim.serialize() : null;
    this.busy=true;
    this.el.innerHTML=`<header><h2 id="archive-title">${label('shelterTitle')}</h2>
      <button data-archive="close" autofocus aria-label="${label('close')}">×</button></header>
      <div class="archive-content" aria-busy="true">${label('shelterRead')}</div>`;
    this.el.showModal();
    this.el.scrollTop=0;
    try {
      await this.run(()=>this.refreshIndex());
    } catch {
      this.available=false;
      this.entries=new Map();
    }
    for (const [slot,text] of [['live',this.live],['local',localSave()]]) {
      if (!text) continue;
      try { this.entries.set(slot,shelfSummary(text,slot)); }
      catch { this.entries.set(slot,{slot,invalid:true}); }
    }
    this.busy=false;
    this.render();
  }

  render(message='', focus=null) {
    const content=this.el.querySelector('.archive-content');
    content.setAttribute('aria-busy',String(this.busy));
    const auto=['live',...(this.recovery?['recovery','local']:['local','recovery']),'previous'];
    const row=slot=>shelfRow(slot,this.entries.get(slot),this);
    content.innerHTML=`<p>${label(!this.available?'shelterOffline':trialProfile?'trialSave':'shelterGuide')}</p>
      <div class="archive-status" role="status">${escape(message)}</div>
      ${auto.filter(slot=>this.entries.has(slot)).map(row).join('')}
      ${this.available ? MANUAL_SHELVES.map(row).join('') : ''}
      <footer><span>${label('shelterOrigin')}</span>${button('choose','','shelterImport')}</footer>
      <input type="file" accept=".json,application/json" hidden>`;
    if (focus) content.querySelector(focus)?.focus();
  }

  dismiss(resume=true) {
    if (this.busy || !this.el?.open) return;
    this.el.close();
    this.live=null;
    this.finish(resume);
    this.finish=null;
  }

  async action(op,slot,file=null) {
    if (this.busy || !this.el.open) return;
    if (op==='close') return this.dismiss();
    if (op==='choose') return this.el.querySelector('input[type=file]').click();
    if (op==='back') {
      const action=this.confirmation?.op;
      this.confirmation=null;
      return this.render('',`[data-shelf="${slot}"] [data-archive="${action}"]`);
    }
    const replace=op==='write' && this.entries.has(slot);
    if (replace || (op==='open' && this.playing)) {
      this.confirmation={slot,op};
      this.render('', '[data-archive="back"]');
      this.el.querySelector('.archive-check')?.scrollIntoView({block:'nearest'});
      return;
    }
    if (op==='confirm') {
      if (!this.confirmation || this.confirmation.slot!==slot) return;
      op=this.confirmation.op;
    }
    this.confirmation=null;
    this.busy=true;
    let message='';
    try {
      if (op==='write' && this.live && MANUAL_SHELVES.includes(slot)) {
        this.render(tr('shelterWrite'));
        const saved=await this.run(()=>writeShelf(slot,this.live));
        this.entries.set(slot,saved);
        message=tr('shelterCopied',{slot});
      } else if (op==='export') {
        const raw=await this.read(slot);
        if (!raw) throw new Error('loadError');
        this.game.ui.exportSave(raw,this.entries.get(slot).tick);
      } else if (op==='open' || op==='loadFile') {
        const raw=file ? await file.text() : await this.read(slot);
        this.game.importSave(raw);
        this.busy=false;
        this.dismiss(false);
        const shell=this.game.m6Shell;
        shell.pauseVisible=false;
        shell.hideTitle();
        this.game.setSpeed(0);
        this.game.ui.focusShelter?.();
        this.game.canvas.focus();
        return;
      }
    } catch {
      message=tr(op==='write'?'shelterSaveFailure':'shelterInvalid');
    }
    this.busy=false;
    this.render(message,slot?`[data-shelf="${slot}"] button`:'[data-archive="choose"]');
  }
}
