import { TIME, WORLD } from '../data/balance.js';
import { roomDefinition } from '../data/rooms.js';
import { WORK_GROUPS, WORK_RULES, workFor } from '../data/works.js';
import { tr } from '../data/strings.fr.js';
import { demieCount, demieDates } from '../sim/demies.js';
import { commissionedWork, workSiteError } from '../sim/works.js';
import { gameDialog, pauseForDialog } from './dialog.js';
import { drawWorkPlan } from '../render/workPlans.js';
import { calendarDate, excavationDisplayName } from './models.js';

const escape = text => String(text).replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const label = (key, values) => escape(tr(key, values));
const hours = WORK_RULES.setupTicks / TIME.TICKS_PER_HOUR;
const hhmm = t => [Math.floor(t / TIME.TICKS_PER_HOUR), t % TIME.TICKS_PER_HOUR]
  .map(n => String(n).padStart(2, '0')).join('∶');
const roomDepth = r => r.y - WORLD.SURFACE_Y;
const workName = type => tr('workName_' + type);

function standingWork(sim, group) {
  const item = sim.m6?.works?.[group.id];
  if (!item) return null;
  const room = sim.excavation?.(item.roomId) ?? sim.excavations?.find(r => r.id === item.roomId);
  return room?.state === 'fitted' && room.roomType === item.roomType ? item : null;
}

export function workMilestones(sim) {
  const count = demieCount(sim.tick);
  const open = WORK_GROUPS.filter(group => group.demie <= count && !standingWork(sim,group));
  const next = WORK_GROUPS.find(group => group.demie > count);
  const text = open.length ? tr('workAvailable', { n: open.length })
    : next ? tr('workPhase', { n: next.demie })
      : tr('workDone', { n: WORK_GROUPS.length, total: WORK_GROUPS.length });
  return { text, count, pending: open.length, first: (open[0] ?? next ?? WORK_GROUPS[0]).id };
}

function effect(spec) {
  const amount = spec.roomType === 'commons' ? spec.bonus : Math.round(spec.bonus * 100);
  return label('workEffect_' + spec.roomType, { amount });
}

export function workStatus(sim, room, spec) {
  const current = commissionedWork(sim, room);
  const error = workSiteError(room, spec);
  if (!room) return { text: tr('workNoSite'), tone: 'muted' };
  if (current) {
    if (error) return { text: tr('workPaused', { reason: tr(error) }), tone: 'warn' };
    if (current.readyTick > sim.tick) {
      return { text: tr('workPending', { time: hhmm(current.readyTick - sim.tick) }), tone: 'pending' };
    }
    return { text: tr('workActive'), tone: 'ok' };
  }
  return error ? { text: tr(error), tone: 'warn' } : { text: tr('workReady'), tone: 'ok' };
}

export function workRoomPanel(sim, room) {
  const spec = workFor(room.roomType);
  if (!spec || room.state !== 'fitted') return '';
  const current = commissionedWork(sim, room);
  const status = workStatus(sim, room, spec);
  return `<button type="button" class="work-in-room" data-action="works" aria-haspopup="dialog">
    <strong>${escape(workName(room.roomType))}</strong>
    <span class="work-${status.tone}">${escape(status.text)}</span>
    <span>${current ? effect(spec) : label('workTitle') + ' · ' + label('workPhase', { n: spec.group.demie })} →</span>
  </button>`;
}

function card(sim, spec, group, state) {
  const type = spec.roomType;
  const def = roomDefinition(type);
  const incumbent = standingWork(sim, group);
  const options = sim.excavations.filter(r => r.roomType === type && r.state === 'fitted' && r.kind === 'room');
  const chosen = options.find(r => r.id === state.rooms[type]) ?? options.find(r => commissionedWork(sim, r))
    ?? options.find(r => !workSiteError(r, spec)) ?? options[0];
  const active = commissionedWork(sim, chosen);
  const canAssign = chosen && !active && !workSiteError(chosen, spec) && demieCount(sim.tick) >= group.demie;
  const status = workStatus(sim, chosen, spec);
  const cost = Object.entries(def.cost).map(([id,n]) => label(id) + ' ×' + n);
  if (def.powerKw) cost.push(label('kilowatts', { value: def.powerKw }));
  const confirm = canAssign && incumbent && state.proposal?.excavationId === chosen.id;
  const select = chosen ? `<div class="works-rooms">
    <select data-work-room="${type}" aria-label="${label('workRooms', { name: workName(type) })}">
      ${options.map(r => `<option value="${r.id}" ${r === chosen ? 'selected' : ''}>${label('workRoom', {
        name: excavationDisplayName(sim.excavations, r), w: r.w, h: r.h, depth: roomDepth(r),
      })}</option>`).join('')}
    </select>
    <button data-work="locate" data-room="${chosen.id}" title="${label('workLocate')}" aria-label="${label('workLocate')}">⌖</button>
    </div>` : '';
  return `<section class="works-card${active ? ' has-team' : ''}">
    <canvas aria-hidden="true" data-work-plan="${type}" width="900" height="285"></canvas>
    <div class="works-info">
      <small>${label(type)}</small>
      <h3>${escape(workName(type))}</h3>
      <strong class="works-effect">${effect(spec)}</strong>
      <p>${label('workNote_' + type)}</p>
      <div class="works-needs">
        <b>${label('workSize', spec)}${spec.depth ? ' · ' + label('workDepth',spec) : ''}</b>
        <span>${label('workFitCost')} · ${cost.join(' · ')}</span>
      </div>
      <div class="works-choices">
        ${select}
        <p class="work-${status.tone}" role="status">${escape(status.text)}</p>
        ${confirm ? `<p class="works-loss">${label('workLoss', { name: workName(incumbent.roomType), hours })}</p>
          <div class="works-actions">
            <button data-work="back">${label('workBack')}</button>
            <button data-work="confirm" class="transfer">${label('workConfirm')}</button>
          </div>` :
          `<div class="works-actions">
            <button data-work="draw" data-type="${type}">${label('workDraw')}</button>
            ${canAssign ? `<button data-work="assign" class="assign" data-type="${type}" data-room="${chosen.id}">${label(incumbent ? 'workSwitch' : 'workStart')}</button>` : ''}
          </div>`}
      </div>
    </div>
  </section>`;
}

export function worksHtml(sim, state) {
  const group = WORK_GROUPS.find(g => g.id === state.group) ?? WORK_GROUPS[0];
  const count = demieCount(sim.tick);
  const current = sim.m6?.works?.[group.id];
  const date = demieDates()[group.demie - 1].tick;
  const hint = count < group.demie
    ? label('workUnlock', { n: group.demie, date: tr('date', calendarDate(date)), time: hhmm(date % TIME.TICKS_PER_DAY) })
    : current ? label(standingWork(sim,group) ? 'workCurrent' : 'workRuined',
      { name: workName(current.roomType) }) : label('workNew');
  return `<header>
      <div><small>${label('workSubtitle')}</small><h2 id="works-title">${label('workTitle')}</h2></div>
      <button data-work="close" autofocus aria-label="${label('close')}">×</button>
    </header>
    <div class="works-main">
      <p id="works-rules">${label('workRules')}</p>
      <div class="works-groups" role="group" aria-label="${label('demiesTitle')}">${WORK_GROUPS.map(g =>
        `<button data-work="group" data-group="${g.id}" aria-pressed="${group === g}">
          <span>${label('workPhase', { n:g.demie })}${standingWork(sim,g) ? ' ✓' : ''}</span>
          <b>${label('workGroup_' + g.id)}</b>
        </button>`).join('')}</div>
      <p class="works-hint" aria-live="polite">${state.error ? label(state.error) : hint}</p>
      <div class="works-grid">${group.options.map(spec => card(sim, spec, group, state)).join('')}</div>
      <footer>${label('workTiming', { hours })}</footer>
    </div>`;
}

export class WorksDialog {
  constructor(game, menu) {
    this.game = game;
    this.menu = menu;
    this.el = gameDialog('great-works', 'works-title', () => this.dismiss());
    this.el.setAttribute('aria-describedby', 'works-rules');
    this.el.addEventListener('click', event => {
      const button = event.target.closest('button[data-work]');
      if (button) this.action(button);
    });
    this.el.addEventListener('change', event => {
      const type = event.target.dataset.workRoom;
      if (!workFor(type)) return;
      this.state.rooms[type] = Number(event.target.value);
      this.state.error = this.state.proposal = null;
      this.render(`[data-work-room="${type}"]`);
    });
  }

  open(room = null) {
    if (this.el.open) return;
    const game = this.game;
    if (game.sim.exodus?.result || game.sim.veillee?.session) return;
    this.sim = game.sim;
    const group = workFor(room?.roomType)?.group.id ?? workMilestones(this.sim).first;
    this.state = { group, rooms: room ? { [room.roomType]: room.id } : {} };
    this.finish = pauseForDialog(game);
    this.render();
    this.el.showModal();
    this.el.scrollTop = 0;
  }

  dismiss(resume = true) {
    if (!this.el.open) return;
    this.el.close();
    this.finish(resume, this.menu.root.querySelector('[data-action="works"]'));
    this.finish = this.sim = this.state = null;
  }

  render(focus = null) {
    this.el.innerHTML = worksHtml(this.sim, this.state);
    for (const canvas of this.el.querySelectorAll('canvas[data-work-plan]')) drawWorkPlan(canvas, canvas.dataset.workPlan);
    if (focus) this.el.querySelector(focus)?.focus({ preventScroll: true });
  }

  action(button) {
    const { work, group, type, room } = button.dataset;
    const { game, state, sim } = this;
    if (work === 'close' || game.sim !== sim) return this.dismiss();
    if (work === 'draw' && workFor(type)) {
      this.dismiss(false);
      game.select(null);
      this.menu.planFor(type, workFor(type));
      return;
    }
    if (work === 'locate') {
      const r = sim.excavation(Number(room));
      if (!r) return;
      this.dismiss(false);
      game.setTool({ type: 'select' });
      game.select({ type: 'excavation', id: r.id });
      game.camera.targetZoom = 2;
      game.camera.focus(r.x + r.w / 2, r.y + r.h / 2);
      return;
    }
    state.error = null;
    if (work === 'assign' && workFor(type)?.group.id === state.group) {
      const old = sim.m6?.works?.[state.group];
      state.proposal = { type: 'commissionWork', roomType: type, excavationId: Number(room), replacesId: old?.roomId ?? null };
      if (old && standingWork(sim,workFor(type).group)) {
        this.render('[data-work="back"]');
        this.el.querySelector('[data-work="confirm"]').scrollIntoView({ block: 'nearest' });
        return;
      }
    }
    if ((work === 'assign' || work === 'confirm') && state.proposal) {
      const result = game.apply(state.proposal);
      if (!result.ok) state.error = result.error;
    }
    state.proposal = null;
    if (work === 'group') state.group = group;
    this.render(`[data-group="${state.group}"]`);
  }
}
