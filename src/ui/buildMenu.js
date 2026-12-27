import { FITTABLE_ROOMS, roomDefinition } from '../data/rooms.js';
import { getLanguage, tr } from '../data/strings.fr.js';
import { fittingModel, formatReserveDays, reserveStatusModel, roomProductionModel } from './models.js';
import { formatNumber } from './tooltips.js';
import { charterPanel, researchPanel } from './socialPanels.js';
import { WorksDialog, workMilestones } from './works.js';
import { ShoringDialog, supportLabels } from './shoring.js';
import { savedProject } from './v2Dig.js';
import { productionText } from './output.js';
import { surfacePanel } from './m4Panels.js';

const LININGS = ['none', 'timber', 'bolts', 'steelArch', 'shotcrete', 'boltsShotcrete'];
const COATINGS = ['none', 'waterproof', 'insulation', 'leadLining', 'whitewash'];
const KINDS = ['room', 'gallery', 'shaft', 'quarry'];
const ROOM_GROUPS = Object.freeze([
  { key: 'living', rooms: ['dorm', 'infirmary', 'commons', 'school', 'chapel', 'archive', 'workshop', 'lab', 'exodusDepot', 'ossuary', 'storage'] },
  { key: 'food', category: 'food' },
  { key: 'water', category: 'water' },
  { key: 'air', category: 'air' },
  { key: 'energy', rooms: ['diesel', 'bikeDynamo', 'microHydro', 'geothermal', 'rtg', 'battery', 'surfaceSolar', 'heater', 'heatExchanger', 'elevator'] },
]);

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[character]));

function options(keys, selected, sim = null) {
  return keys.map((key) => {
    const researchLocked = sim && (key === 'boltsShotcrete' || ['insulation', 'leadLining', 'whitewash'].includes(key))
      && !(sim.research?.completed ?? []).includes(key);
    return `<option value="${key}" ${key === selected ? 'selected' : ''} ${researchLocked ? 'disabled' : ''} title="${escapeHtml(researchLocked ? tr('researchLocked') : tr(key))}">${escapeHtml(tr(key))}</option>`;
  }).join('');
}

function fittingValues(definition) {
  return {
    w: definition.minW,
    h: definition.minH,
    kinds: (definition.kinds ?? ['room']).map((kind) => tr(kind)).join(', '),
  };
}

function roomOptions(selected, sim, excavation) {
  return ROOM_GROUPS.map((group) => {
    const keys = FITTABLE_ROOMS.filter((key) => {
      const definition = roomProductionModel({ roomType: key }).definition;
      return group.rooms ? group.rooms.includes(key) : definition?.category === group.category;
    }).sort((a, b) => tr(a).localeCompare(tr(b), getLanguage()));
    const entries = keys.map((key) => {
      const model = fittingModel(sim, excavation, key);
      const disabled = Boolean(excavation && !model.ok);
      const reason = disabled ? tr(model.error, fittingValues(model.definition)) : tr(key);
      return `<option value="${key}" ${key === selected ? 'selected' : ''} ${disabled ? 'disabled' : ''} title="${escapeHtml(reason)}">${escapeHtml(tr(key))}</option>`;
    }).join('');
    const label = `${tr(`categoryIcon_${group.key}`)} ${tr(`category_${group.key}`)}`;
    return `<optgroup label="${escapeHtml(label)}" data-category="${group.key}">${entries}</optgroup>`;
  }).join('');
}

function fittingDetails(sim, excavation, roomType, explicitError = null) {
  const model = fittingModel(sim, excavation, roomType);
  if (!model.definition) return `<p class="fit-status red">${escapeHtml(tr(model.error ?? 'invalidPlacement'))}</p>`;
  const definition = model.definition;
  const requirements = tr('roomMinSize', {
    w: formatNumber(definition.minW, true),
    h: formatNumber(definition.minH, true),
  });
  const cost = Object.entries(definition.cost).map(([key, amount]) => `${escapeHtml(tr(key))} ${formatNumber(amount, true)}`).join(' · ');
  // Avec la largeur réelle de la salle visée : une culture large rend davantage.
  const production = roomProductionModel({ roomType, w: excavation?.w },sim).entries.slice(0, 2)
    .map((entry) => escapeHtml(productionText(entry))).join(' · ');
  const error = explicitError ?? model.error;
  const values = { w: definition.minW, h: definition.minH, kinds: (definition.kinds ?? ['room']).map((kind) => tr(kind)).join(', ') };
  const status = !excavation
    ? `<p class="menu-note">${escapeHtml(tr('v2FitPick'))}</p>`
    : error ? `<p class="fit-status red" role="alert">${escapeHtml(tr(error, values))}</p>`
    : `<p class="fit-status green">${escapeHtml(tr('fitReady'))}</p>`;
  const missing = model.missing.length
    ? `<ul class="fit-missing">${model.missing.map((entry) => `<li>${escapeHtml(tr('missingResource', {
      resource: tr(entry.key), required: formatNumber(entry.required, true), available: formatNumber(entry.available, true),
    }))}</li>`).join('')}</ul>` : '';
  return `<dl class="fit-facts"><div><dt>${escapeHtml(tr('minimumSize'))}</dt><dd>${escapeHtml(requirements)}</dd></div><div><dt>${escapeHtml(tr('cost'))}</dt><dd>${cost || escapeHtml(tr('noCost'))}</dd></div>${production ? `<div><dt>${escapeHtml(tr('production'))}</dt><dd>${production}</dd></div>` : ''}</dl>${status}${missing}`;
}

export class BuildMenu {
  constructor(game, ui, root = document.querySelector('#build-menu')) {
    this.game = game;
    this.ui = ui;
    this.root = root;
    this.tab = 'dig';
    this.digSettings = { kind: 'room', shape: 'flat', lining: 'none' };
    this.supportLining = 'timber';
    this.coating = 'waterproof';
    this.propMaterial = 'wood';
    this.roomType = FITTABLE_ROOMS[0] ?? 'dorm';
    this.fitError = null;
    this.project = null;
    this.sim = game.sim;
    this.build();
    this.root?.addEventListener('click', (event) => this.onClick(event));
    this.root?.addEventListener('change', (event) => this.onChange(event));
    this.refresh();
  }

  build() {
    if (!this.root) return;
    this.root.innerHTML = `<div class="menu-tabs" role="tablist">
      <button type="button" data-tab="dig" class="active" role="tab">${tr('dig')}</button>
      <button type="button" data-tab="fit" role="tab">${tr('fit')}</button>
      <button type="button" data-tab="support" role="tab">${tr('support')}</button>
      <button type="button" data-tab="surface" role="tab">${tr('surfaceTab')}</button>
      <button type="button" data-tab="charter" role="tab">${tr('charter')}</button>
      <button type="button" data-tab="research" role="tab">${tr('research')}</button>
    </div>
    <button type="button" class="works-launch" data-action="works" aria-haspopup="dialog">
      <span aria-hidden="true">◇</span> ${escapeHtml(tr('workTitle'))}<small data-works-badge></small>
    </button>
    <button type="button" class="wide undo-dig" data-action="undo-dig" aria-keyshortcuts="Control+Z Meta+Z" disabled><span aria-hidden="true">↶</span> ${escapeHtml(tr('undoDig'))}</button>
    <div class="menu-page" data-page="dig">
      <div class="tool-grid">${KINDS.map((kind) => `<button type="button" data-kind="${kind}" title="${escapeHtml(tr(`${kind}Hint`))}"><span class="tool-mark ${kind}" aria-hidden="true"></span><span>${escapeHtml(tr(kind))}</span></button>`).join('')}</div>
      <p class="tool-hint" data-kind-hint>${tr('roomHint')}</p>
      <label>${tr('shape')}<select data-setting="shape" aria-label="${tr('shape')}">${options(['flat', 'vault', 'round'], 'flat')}</select></label>
      <label>${tr('lining')}<select data-setting="digLining" aria-label="${tr('lining')}">${options(LININGS, 'none')}</select></label>
      <p class="menu-note" data-drawing-advice>${tr('previewHelp')}</p>
      <div class="project-group" role="group" aria-label="${tr('v2FitLabel')}">
        <button type="button" data-project="well">${tr('v2FitWell')}</button>
        <button type="button" data-project="filterPlant">${tr('v2FitPlant')}</button>
        <button type="button" data-project="insectFarm">${tr('v2FitFarm')}</button>
        <button type="button" data-action="survey">${tr('v2ShowWater')}</button>
      </div>
    </div>
    <div class="menu-page" data-page="fit" hidden>
      <p class="menu-note fit-intro">${tr('fitHelp')}</p>
      <div class="fit-threats" data-fit-threats></div>
      <label>${tr('roomType')}<select data-setting="roomType" aria-label="${tr('roomType')}">${roomOptions(this.roomType, this.game.sim, null)}</select></label>
      <button type="button" class="wide" data-action="draw-room">${tr('v2PlanRoom')}</button>
      <div class="fit-details" data-fit-details></div>
      <button type="button" class="wide primary" data-action="fit">${tr('fitRoom')}</button>
    </div>
    <div class="menu-page" data-page="support" hidden>
      <p class="menu-note" data-shore-target></p>
      <button type="button" class="wide shore-open" data-action="study" aria-haspopup="dialog">${tr('shoreOpen')} <span aria-hidden="true">↗</span></button>
      <label>${tr('lining')}<select data-setting="supportLining">${options(LININGS.filter((key) => key !== 'none'), 'timber')}</select></label>
      <button type="button" class="wide primary" data-action="lining">${tr('reinforce')}</button>
      <label>${tr('coating')}<select data-setting="coating">${options(COATINGS, 'waterproof')}</select></label>
      <button type="button" class="wide" data-action="coating">${tr('applyCoating')}</button>
      <label>${tr('propMaterial')}<select data-setting="propMaterial">${options(['wood', 'metal', 'concrete'], 'wood')}</select></label>
      <button type="button" class="wide" data-action="prop">${tr('prop')}</button>
      <div class="support-actions"><button type="button" data-action="repair">${tr('repair')}</button><button type="button" data-action="door">${tr('door')}</button></div>
      <button type="button" class="wide danger-button" data-action="cancel">${tr('cancelDig')}</button>
    </div>
    <div class="menu-page surface-page" data-page="surface" hidden><div data-surface-panel></div></div>
    <div class="menu-page social-page" data-page="charter" hidden><div data-charter-panel></div></div>
    <div class="menu-page social-page" data-page="research" hidden><div data-research-panel></div></div>
    <details class="persistence"><summary>${tr('persistence')}</summary><div><button type="button" data-action="save">${tr('save')}</button><button type="button" data-action="load">${tr('load')}</button><button type="button" data-action="shelters" aria-haspopup="dialog">${tr('shelters')}</button><button type="button" data-action="export-save">${tr('exportSave')}</button><button type="button" data-action="import-save">${tr('importSave')}</button></div></details>
    <button type="button" class="wide select-tool" data-action="select">${tr('selectTool')}</button>`;
    this.workBadge = this.root.querySelector('[data-works-badge]');
    this.refreshWorks();
    this.undoButton = this.root.querySelector('[data-action="undo-dig"]');
    this.undoTarget = undefined;
    this.refreshUndo();
  }

  latestDig() {
    if (this.game.sim.exodus?.result) return null;
    // Excavations are appended in order and retained in saves. Automatic rescue
    // tunnels and fragments created by a collapse have no player order to undo.
    return this.game.sim.excavations?.findLast((excavation) =>
      !excavation.initial && excavation.rescueSourceId == null && excavation.fragmentOf == null
      && (excavation.state === 'planned' || excavation.state === 'digging')) ?? null;
  }

  refreshUndo() {
    if (!this.undoButton) return;
    const target = this.latestDig();
    if (target === this.undoTarget) return;
    this.undoButton.disabled = !target;
    this.undoButton.title = target
      ? tr('undoDigHelp', { kind: tr(target.kind), x: target.x, y: target.y })
      : tr('undoDigEmpty');
    this.undoTarget = target;
  }

  undoLastDig() {
    const target = this.latestDig();
    // Work can finish between seeing the button and clicking it. Never cancel
    // an older drawing in place of the one the control was offering.
    if (!target || target !== this.undoTarget) {
      const message = this.undoTarget ? 'undoDigUnavailable' : 'undoDigEmpty';
      this.refreshUndo();
      this.ui.toast(message);
      return false;
    }
    const result = this.game.apply({ type: 'cancel', excavationId: target.id });
    if (result.ok && this.game.selection?.type === 'excavation' && this.game.selection.id === target.id
      && !this.game.sim.excavation(target.id)) this.game.select(null);
    this.ui.toast(result.ok ? (target.dugCells.length ? 'undoDigPartial' : 'undoDigDone') : 'actionFailed');
    return result.ok;
  }

  setTab(tab) {
    this.tab = tab;
    this.root?.classList?.toggle('charter-open', tab === 'charter');
    this.root?.classList?.toggle('research-open', tab === 'research');
    this.root?.classList?.toggle('surface-open', tab === 'surface');
    for (const button of this.root?.querySelectorAll('[data-tab]') ?? []) {
      const active = button.dataset.tab === tab;
      button.classList.toggle('active', active);
      button.setAttribute('aria-selected', String(active));
    }
    for (const page of this.root?.querySelectorAll('[data-page]') ?? []) page.hidden = page.dataset.page !== tab;
  }

  // A project is a drawing aid. It spends nothing and never places a room.
  planFor(roomType, target = null) {
    const definition = roomDefinition(roomType);
    if (!definition) return;
    this.roomType = roomType;
    this.fitError = null;
    this.project = { roomType, w: target?.w ?? definition.minW, h: target?.h ?? definition.minH,
      ...(target?.group ? { work: true } : {}) };
    const kind = definition.kinds?.[0] ?? 'room';
    this.digSettings = { kind, shape: 'vault', lining: 'none' };
    this.game.showAquifers = !!definition.requiresAquifer;
    if (this.ui.m6Panels) this.ui.m6Panels.notebookHidden = true;
    if (this.game.showAquifers && this.game.camera?.targetZoom < 1.5) this.ui.focusShelter?.();
    this.setTab('dig');
    this.game.overlay = 'constraints';
    this.game.setTool({ type: 'dig', ...this.digSettings });
    this.root?.scrollTo?.(0, 0);
    this.refresh();
  }

  prepareProject(room) {
    const target = savedProject(room);
    if (!target || room.state !== 'dug') return;
    this.roomType = target.roomType;
    this.fitError = null;
    this.setTab('fit');
    this.game.setTool({ type:'select' });
    this.refresh();
    this.root?.querySelector?.('[data-setting="roomType"]')?.focus?.();
  }

  refreshProject() {
    const survey = this.root.querySelector('[data-action="survey"]');
    if (survey) {
      survey.textContent = tr(this.game.showAquifers ? 'v2HideWater' : 'v2ShowWater');
      survey.setAttribute?.('aria-pressed', String(!!this.game.showAquifers));
    }
    const drawing = this.game.tool.type === 'dig' && this.project;
    const hint = this.root.querySelector('[data-drawing-advice]');
    if (hint) {
      const room = drawing ? tr('v2Drawing', { ...drawing,
        room: tr(drawing.work ? 'workName_' + drawing.roomType : drawing.roomType) }) : '';
      hint.textContent = [room, this.game.showAquifers ? tr('v2WaterTip') : ''].filter(Boolean).join(' · ') || tr('previewHelp');
      hint.classList?.toggle('project-advice', !!drawing || this.game.showAquifers);
    }
    for (const button of this.root.querySelectorAll('[data-project]')) {
      button.setAttribute('aria-pressed', String(drawing?.roomType === button.dataset.project));
    }
  }

  // Refresh only the visible page. The player can leave a partly dug room
  // selected until the fit button becomes available.
  refreshWorks() {
    if (!this.workBadge) return;
    const { text, pending } = workMilestones(this.game.sim);
    if (this.workBadge.textContent !== text) this.workBadge.textContent = text;
    this.workBadge.classList?.toggle('ready', pending > 0);
  }

  openWorks(room = null) {
    this.works ??= new WorksDialog(this.game, this);
    this.works.open(room);
  }

  refreshSurface(live = false) {
    const host = this.root.querySelector('[data-surface-panel]');
    const sim = this.game.sim;
    if (!host || !this.ui.m4Panels || host.closest?.('[hidden]')) return;
    if (live && sim === this.surfaceSim && sim.tick === this.surfaceTick) return;
    this.surfaceSim = sim;
    this.surfaceTick = sim.tick;
    const markup = surfacePanel(sim, this.ui.m4Panels.surfaceState());
    if (live && host.ownerDocument) {
      // Keep native controls in place, especially open selects, crew scroll
      // and the uncommitted value in the radiation threshold field.
      const fresh = host.ownerDocument.createElement('template');
      fresh.innerHTML = markup;
      const next = fresh.content;
      const sites = '[data-m4-setting="expeditionSite"]';
      const crew = Array.from(host.querySelectorAll('[data-m4-crew]'));
      const updated = Array.from(next.querySelectorAll('[data-m4-crew]'));
      const sameIds = crew.length === updated.length &&
        crew.every((node,i)=>node.dataset.m4Crew === updated[i].dataset.m4Crew);
      if (sameIds && host.querySelector(sites)?.innerHTML === next.querySelector(sites)?.innerHTML) {
        for (const piece of next.querySelectorAll('[data-surface-live]')) {
          const old = host.querySelector(`[data-surface-live="${piece.dataset.surfaceLive}"]`);
          if (old && old.innerHTML !== piece.innerHTML) old.replaceChildren(...piece.childNodes);
        }
        for (const [i,box] of crew.entries()) {
          const before=box.closest('label'), after=updated[i].closest('label');
          box.checked=updated[i].checked;
          box.disabled=updated[i].disabled;
          before.classList.toggle('disabled',box.disabled);
          const details=before.querySelector('small'), value=after.querySelector('small');
          if (details.innerHTML !== value.innerHTML) details.replaceWith(value);
        }
        const launch = '[data-m4-action="expeditionPreview"]';
        host.querySelector(launch).disabled = next.querySelector(launch).disabled;
        return;
      }
    }
    const focused = host.ownerDocument?.activeElement;
    const focus = host.contains?.(focused) ? focused.dataset : null;
    const picker = host.querySelector?.('.crew-picker');
    const scroll = picker?.scrollTop ?? 0;
    host.innerHTML = markup;
    if (scroll) host.querySelector('.crew-picker').scrollTop = scroll;
    if (focus?.m4Crew != null) host.querySelector(`[data-m4-crew="${focus.m4Crew}"]`)?.focus({preventScroll:true});
    else if (focus?.m4Setting) host.querySelector(`[data-m4-setting="${focus.m4Setting}"]`)?.focus({preventScroll:true});
  }

  openStudy(room) {
    if (!room || room.state==='collapsed') return this.ui.toast('noTarget');
    this.shoring ??= new ShoringDialog(this.game);
    this.shoring.open(room,this.propMaterial);
  }

  refreshSupport() {
    if (this.tab!=='support' || !this.root) return;
    const sim=this.game.sim;
    const room=this.game.selection?.type==='excavation' ? sim.excavation(this.game.selection.id) : null;
    const notes=supportLabels(sim,room,this);
    const target=this.root.querySelector('[data-shore-target]');
    if (target && target.innerHTML!==notes.status)target.innerHTML=notes.status;
    const defaults={lining:'reinforce',coating:'applyCoating',prop:'prop'};
    for (const [action,key] of Object.entries(defaults)) {
      const button=this.root.querySelector(`[data-action="${action}"]`);
      const text=notes[action] ?? tr(key);
      if(button && button.textContent!==text)button.textContent=text;
    }
  }

  refreshLive() {
    this.refreshSupport();
    this.refreshWorks();
    if (this.tab === 'surface' && this.root) this.refreshSurface(true);
    if (this.tab !== 'fit' || !this.root) return;
    this.fitError = null;
    this.refreshFit();
  }

  onClick(event) {
    const project = event.target.closest('[data-project]');
    if (project) return this.planFor(project.dataset.project);
    const tab = event.target.closest('[data-tab]');
    if (tab) {
      this.setTab(tab.dataset.tab);
      if (['fit', 'surface', 'charter', 'research'].includes(tab.dataset.tab)) this.game.setTool({ type: 'select' });
      if (tab.dataset.tab === 'surface') {
        if (this.game.setOverlay) this.game.setOverlay('radiation');
        else this.game.overlay = 'radiation';
      }
      this.refresh();
      return;
    }
    const m4Button = event.target.closest('[data-m4-action]');
    if (m4Button && this.ui.m4Panels?.handleAction(m4Button.dataset.m4Action, m4Button)) return;
    const threatButton = event.target.closest('[data-overlay-target]');
    if (threatButton) {
      this.ui.openReserve?.(threatButton.dataset.overlayTarget);
      if (!this.ui.openReserve) {
        if (this.game.setOverlay) this.game.setOverlay(threatButton.dataset.overlayTarget);
        else this.game.overlay = threatButton.dataset.overlayTarget;
      }
      this.refresh();
      return;
    }
    const kindButton = event.target.closest('[data-kind]');
    if (kindButton) {
      this.project = null;
      this.digSettings.kind = kindButton.dataset.kind;
      this.game.setTool({ type: 'dig', ...this.digSettings });
      this.game.overlay = 'constraints';
      this.refresh();
      return;
    }
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const action = button.dataset.action;
    if (action === 'works') return this.openWorks();
    if (action === 'study') return this.openStudy(this.game.sim.excavation(this.game.selection?.id));
    if (action === 'draw-room') return this.planFor(this.roomType);
    if (action === 'survey') {
      this.game.showAquifers = !this.game.showAquifers;
      if (this.game.showAquifers && this.game.camera?.targetZoom < 1.5) this.ui.focusShelter?.();
      this.refreshProject();
      return;
    }
    if (action === 'undo-dig') {
      this.undoLastDig();
      return;
    }
    if (action === 'law' || action === 'research') {
      const order = action === 'law'
        ? { type: 'law', lawId: button.dataset.lawId }
        : { type: 'research', nodeId: button.dataset.nodeId };
      const result = this.game.apply(order);
      if (!result?.ok) this.ui.toast(result?.error ?? 'actionFailed');
      this.refresh();
      return;
    }
    const excavationId = this.game.selection?.type === 'excavation' ? this.game.selection.id : null;
    if (action === 'select') this.game.setTool({ type: 'select' });
    else if (action === 'save') this.game.saveLocal();
    else if (action === 'load') {
      if (this.game.shelters) this.game.shelters.loadLatest();
      else this.game.loadLocal();
    } else if (action === 'shelters') this.game.shelters?.open();
    else if (action === 'export-save') this.ui.exportSave();
    else if (action === 'import-save') this.ui.importSave();
    else if (action === 'fit') {
      const selectedExcavation = excavationId === null ? null : this.game.sim.excavation(excavationId);
      const result = this.ui.applyOrder({ type: 'fit', excavationId, roomType: this.roomType });
      this.fitError = result?.ok ? null : fittingModel(this.game.sim, selectedExcavation, this.roomType).error ?? result?.error ?? 'actionFailed';
      if (!result?.ok) this.ui.toast(this.fitError);
    } else if (action === 'lining') this.ui.applyOrder({ type: 'lining', excavationId, lining: this.supportLining });
    else if (action === 'coating') this.ui.applyOrder({ type: 'coating', excavationId, coating: this.coating });
    else if (action === 'repair' || action === 'cancel') this.ui.applyOrder({ type: action, excavationId });
    else if (action === 'prop') this.game.setTool({ type: 'support', excavationId, material: this.propMaterial });
    else if (action === 'door') this.game.setTool({ type: 'door', excavationId });
    this.refresh();
  }

  onChange(event) {
    if (this.ui.m4Panels?.handleChange(event.target)) return;
    const setting = event.target.dataset.setting;
    if (!setting) return;
    const value = event.target.value;
    if (setting === 'shape' || setting === 'digLining') {
      if (setting === 'shape') this.digSettings.shape = value;
      else this.digSettings.lining = value;
      if (this.game.tool.type === 'dig') this.ui.changeTool({ [setting === 'shape' ? 'shape' : 'lining']: value });
      else this.game.setTool({ type: 'dig', ...this.digSettings });
      this.game.overlay = 'constraints';
    } else if (setting === 'supportLining') this.supportLining = value;
    else if (setting === 'coating') this.coating = value;
    else if (setting === 'propMaterial') {
      this.propMaterial = value;
      if (this.game.tool.type === 'support') this.game.tool.material=value;
    }
    else if (setting === 'roomType') {
      this.roomType = value;
      this.fitError = null;
    }
    this.refresh();
  }

  refresh() {
    if (!this.root) return;
    if (this.sim !== this.game.sim) {
      this.sim = this.game.sim;
      this.project = null;
      this.game.showAquifers = false;
      this.fitError = null;
    }
    const focus = this.game.selection?.type === 'excavation' ? this.game.sim.excavation(this.game.selection.id) : null;
    if (focus !== this.lastPlannedRoom) {
      this.lastPlannedRoom = focus;
      const target = savedProject(focus);
      if (target) { this.roomType = target.roomType; this.fitError = null; }
    }
    this.refreshProject();
    this.refreshWorks();
    if (['support', 'door'].includes(this.game.tool.type) && this.tab !== 'support') this.setTab('support');
    for (const button of this.root.querySelectorAll('[data-kind]')) {
      const active = this.game.tool.type === 'dig' && this.game.tool.kind === button.dataset.kind;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    }
    const hint = this.root.querySelector('[data-kind-hint]');
    if (hint) hint.textContent = tr(`${this.game.tool.kind ?? this.digSettings.kind}Hint`);
    if (this.game.tool.type === 'dig') {
      this.digSettings = {
        kind: this.game.tool.kind,
        shape: this.game.tool.shape ?? 'flat',
        lining: this.game.tool.lining ?? 'none',
      };
    }
    const optionSets = {
      digLining: LININGS,
      supportLining: LININGS.filter((key) => key !== 'none'),
      coating: COATINGS,
    };
    for (const [setting, keys] of Object.entries(optionSets)) {
      const control = this.root.querySelector(`[data-setting="${setting}"]`);
      if (control) control.innerHTML = options(keys, control.value, this.game.sim);
    }
    const values = { shape: this.digSettings.shape, digLining: this.digSettings.lining, supportLining: this.supportLining, coating: this.coating, propMaterial: this.propMaterial, roomType: this.roomType };
    for (const [setting, value] of Object.entries(values)) {
      const control = this.root.querySelector(`[data-setting="${setting}"]`);
      if (control && control.value !== value) control.value = value;
    }
    const selectedExcavation = this.game.selection?.type === 'excavation' ? this.game.sim.excavation(this.game.selection.id) : null;
    const hasExcavation = Boolean(selectedExcavation && selectedExcavation.state !== 'collapsed');
    this.refreshSupport();
    for (const action of ['study', 'lining', 'coating', 'repair', 'prop', 'door', 'cancel']) {
      const button = this.root.querySelector(`[data-action="${action}"]`);
      if (button) button.disabled = !hasExcavation;
    }
    if (!this.root.querySelector('[data-page="fit"]')?.hidden || this.fitError) this.refreshFit();
    this.refreshSurface();
    const charter = this.root.querySelector('[data-charter-panel]');
    if (charter && !charter.closest?.('[hidden]')) charter.innerHTML = charterPanel(this.game.sim);
    const research = this.root.querySelector('[data-research-panel]');
    if (research && !research.closest?.('[hidden]')) research.innerHTML = researchPanel(this.game.sim);
  }

  refreshFit() {
    const selectedExcavation = this.game.selection?.type === 'excavation' ? this.game.sim.excavation(this.game.selection.id) : null;
    const roomTypeControl = this.root.querySelector('[data-setting="roomType"]');
    if (roomTypeControl) {
      const html = roomOptions(this.roomType, this.game.sim, selectedExcavation);
      if (this.lastRooms !== html || this.lastControl !== roomTypeControl) {
        this.lastRooms = html;
        this.lastControl = roomTypeControl;
        roomTypeControl.innerHTML = html;
        roomTypeControl.value = this.roomType;
      }
    }
    const reserves = reserveStatusModel(this.game.sim);
    const threats = this.root.querySelector('[data-fit-threats]');
    if (threats) threats.innerHTML = ['air', 'water'].map((key) => {
      const overlay = key === 'air' ? 'air' : 'water';
      return `<button type="button" class="threat-link ${reserves[key].severity}" data-reserve-link="${key}" data-overlay-target="${overlay}" title="${escapeHtml(tr('threatLayerHint', { overlay: tr(key === 'air' ? 'airOverlay' : 'waterOverlay') }))}">${escapeHtml(tr(key === 'air' ? 'fitThreatAir' : 'fitThreatWater', { days: formatReserveDays(reserves[key]) }))}</button>`;
    }).join('');
    const fitDetails = this.root.querySelector('[data-fit-details]');
    if (fitDetails) fitDetails.innerHTML = fittingDetails(this.game.sim, selectedExcavation, this.roomType, this.fitError);
    const fitButton = this.root.querySelector('[data-action="fit"]');
    if (fitButton) fitButton.disabled = !fittingModel(this.game.sim, selectedExcavation, this.roomType).ok;
  }
}
