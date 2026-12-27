import { EXCAVATION, STRUCTURE } from '../data/balance.js';
import { FITTABLE_ROOMS, roomDefinition } from '../data/rooms.js';
import { workFor } from '../data/works.js';
import { workGeometryError } from '../sim/works.js';
import { tr } from '../data/strings.fr.js';
import { aquiferPreviewHint } from '../sim/waterChain.js';
import { excavationDisplayName } from './models.js';
import { formatNumber, reasonText } from './tooltips.js';

const escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[character]));
const label = (key, values) => escape(tr(key, values));
const number = value => {
  const approximate = Number(Number(value).toFixed(2));
  // Avoid rounding a barely cracked roof up to the exact failure line.
  return formatNumber([STRUCTURE.STABLE_RATIO, STRUCTURE.FAILURE_RATIO].includes(approximate) ? value : approximate);
};
const level = color => color === 'red' ? 'v2DigRed' : color === 'yellow' ? 'v2DigYellow' : 'v2DigGreen';
const line = (key, params = {}, style = '') => `<p class="dig-line ${style}">${label(key, params)}</p>`;
const money = (resource, amount) => `${formatNumber(amount)} ${tr(resource)}`;

function invalidSize(preview) {
  const size = EXCAVATION;
  if (preview.error === 'invalidSize' || preview.error === 'roomTooShort') {
    switch (preview.order?.kind) {
      case 'room': return line('v2DigSizeRoom', { minW: size.ROOM_MIN_W, maxW: size.ROOM_MAX_W, minH: size.ROOM_MIN_H, maxH: size.ROOM_MAX_H });
      case 'gallery': return line('v2DigSizeGallery', { minH: size.GALLERY_MIN_H, maxH: size.GALLERY_MAX_H, max: size.MAX_DIMENSION });
      case 'shaft': return line('v2DigSizeShaft', { minW: size.SHAFT_MIN_W, maxW: size.SHAFT_MAX_W, max: size.MAX_DIMENSION });
    }
  }
  return line(preview.error ?? 'invalidPlacement');
}

function loadMeter(preview) {
  if (preview.ratio == null) return '';
  const warning = STRUCTURE.STABLE_RATIO;
  const danger = STRUCTURE.FAILURE_RATIO;
  const end = danger + (danger - warning);
  const position = value => Math.max(0, Math.min(100, 100 * value / end));
  const style = `--mark:${position(preview.ratio)}%;--warn:${position(warning)}%;--fail:${position(danger)}%`;
  return `<div class="dig-load ${preview.color}">
    <div><strong>${label(level(preview.color))}</strong><b>${label('v2DigRatio', { ratio: number(preview.ratio) })}</b></div>
    <div class="dig-scale" style="${style}" aria-hidden="true"></div>
    <small>${label('v2DigLimits', { warning: number(warning), danger: number(danger) })}</small>
  </div>`;
}

function reasons(preview) {
  if (preview.span == null) return '';
  const { kind, w } = preview.order ?? {};
  const usual = kind === 'gallery' ? EXCAVATION.GALLERY_SECTION : w;
  const merged = preview.span > usual;
  const span = line(merged ? 'v2DigMerged' : 'v2DigSpan', { span: number(preview.span), max: number(preview.maxSpan) }, 'dig-span');
  const facts = preview.reasons ?? [];
  const wall = facts.find(reason => reason.code === 'reasonWall');
  const slab = facts.find(reason => reason.code === 'reasonSlab');
  const segment = preview.segments?.length > 1 && facts.find(reason => reason.code === 'reasonTunnelSegment');
  const important = [segment, wall, slab].filter(Boolean).map(reason => escape(reasonText(reason))).join(' · ');
  const hint = merged && !preview.solution && preview.color !== 'green' ? line('v2DigSeparation') : '';
  return span + (important ? `<p class="dig-line">${important}</p>` : '') + hint;
}

function access(preview) {
  if (!preview.access) return '';
  const key = preview.access === 'plan' ? 'v2DigPlan' : preview.waiting ? 'v2DigWaiting'
    : preview.access === 'passage' ? 'v2DigPassage' : 'v2DigUnlinked';
  if (preview.waiting && preview.access === 'unlinked') return line('v2DigUnlinked', {}, 'dig-no-access yellow');
  return line(key, {}, key === 'v2DigPassage' ? 'dig-access' : 'dig-no-access yellow');
}

function costs(preview, site) {
  const parts = [];
  if (preview.trimmed) parts.push(line('v2DigTrim', { length: preview.trimmed.w }, 'dig-trim'));
  if (!site && preview.costs?.length === 0) parts.push(line('v2DigNoCost'));
  if (preview.costs?.length) {
    const cost = preview.costs.map(item => money(item.resource, item.amount)).join(' · ');
    const short = preview.costs.filter(item => item.short);
    if (!short.length) parts.push(site ? `<p class="dig-line">${escape(cost)}</p>` : line('v2DigCost', { cost }));
    else for (const item of preview.costs) {
      parts.push(line('v2DigMissing', { cost: money(item.resource, item.amount), stock: formatNumber(item.available) }, item.short ? 'red' : ''));
    }
    if (!short.length && preview.costs.some(item => item.shared)) parts.push(line('v2DigShared', {}, 'yellow'));
  }
  if (preview.admissionError) parts.push(line(preview.admissionError === 'digLiningNoResources' ? 'v2DigRefused' : preview.admissionError, {}, 'red'));
  if (preview.pending?.includes('support')) parts.push(line('v2DigPropQueued', {}, 'dig-pending'));
  if (preview.pending?.includes('lining')) parts.push(line('v2DigLiningQueued', {}, 'dig-pending'));
  if (preview.unbraced) parts.push(line('v2DigBeforeBracing', { ratio: number(preview.unbraced.ratio) }, preview.unbraced.color));
  return parts.join('');
}

function options(preview, site) {
  const { solution, roof, order } = preview;
  if (!solution) return '';
  let choice = roof ? line('v2DigShape', { shape: tr(roof.shape), ratio: number(roof.ratio), extra: roof.extra }) : '';
  if (solution.type === 'support') {
    const column = solution.x;
    const cost = money(solution.material, solution.cost[solution.material]);
    choice += line('v2DigProp', { column, position:column-order.x+1, width:order.w, ratio: number(solution.ratio) });
    choice += site
      ? `<button type="button" class="dig-order-prop" data-action="brace-site" data-excavation-id="${order.excavationId}" data-x="${solution.x}">${label('v2DigOrderProp', { cost })}</button>`
      : line('v2DigPlanProp', { cost }, 'dig-secondary');
  } else if (solution.type === 'narrow') {
    choice += line(solution.edge === 'left' ? 'v2DigNarrowLeft' : 'v2DigNarrowRight', { width: solution.w, ratio: number(solution.ratio) });
  }
  return `<div class="dig-option" data-dig-solution="${solution.type}">${choice}</div>`;
}

function neighbors(sim, preview, site) {
  const risks = [...(preview.neighborRisk ?? [])].sort((a, b) => b.ratio - a.ratio);
  const shown = site ? risks : risks.slice(0, 3);
  const more = risks.length - shown.length;
  const lines = shown.map(risk => {
    const params = { name: excavationDisplayName(sim.excavations, risk.id), ratio: formatNumber(risk.ratio) };
    const key = preview.order ? 'v2DigNeighbor' : 'previewNeighborRisk';
    return `<p class="preview-support ${risk.color}" data-preview-neighbor="${risk.id}">${label(key, params)}</p>`;
  });
  return lines.join('') + (more ? line('v2DigNeighborMore', { count: more }) : '');
}

function survey(sim, preview) {
  const geologist = preview.geologist;
  const opinion = geologist ? `<p class="m6-geologist" data-geologist-id="${geologist.id}">${label(geologist.expert ? 'v2DigExact' : 'v2DigRange', {
    name: geologist.name, skill: formatNumber(geologist.skill, true),
    estimate: number(geologist.estimate / 100), min: number(geologist.min / 100), max: number(geologist.max / 100),
  })}</p>` : '';
  // Every game order has a kind. Bare rectangles are still supported by the
  // standalone aquifer inspector, which has no fog-of-war context.
  const water = aquiferPreviewHint(sim, preview.order, { visibleOnly: Boolean(preview.order?.kind) });
  const order = preview.order;
  const well = roomDefinition('well');
  const possible = !order?.kind || (order.kind==='room' && order.w >= well.minW && order.h >= well.minH);
  const hint = water ? `<p class="m6b-aquifer-hint" data-aquifer-hint="${water.key}">${possible
    ? label(water.key, water.params) : label('v2DigWetWall', {w:well.minW, h:well.minH})}</p>` : '';
  const rock = preview.knownGround === false ? label('v2DigKnown') : preview.material ? label(preview.material) : '';
  return `<div class="dig-survey">${hint}${opinion}${rock ? `<small>${rock}</small>` : ''}</div>`;
}

function progress(preview) {
  const width = Math.min(100, 100 * preview.dug / Math.max(1, preview.total));
  return `<div class="dig-progress"><div>${label('v2DigProgress', { dug: preview.dug, total: preview.total })}<span>${label('v2DigActive', { count: preview.active })}</span></div>
    <div class="meter"><i style="width:${width}%"></i></div></div>`;
}

export function savedProject(room) {
  const type = room?.plan?.roomType;
  if (room?.roomType || room?.state === 'collapsed' || !FITTABLE_ROOMS.includes(type)) return null;
  const def = roomDefinition(type);
  if (!(def.kinds ?? ['room']).includes(room.kind) || def.foundOnly) return null;
  const work = room.plan.work && workFor(type);
  return { roomType:type, w:work?.w ?? def.minW, h:work?.h ?? def.minH, work:!!work };
}

export function projectButton(sim,room) {
  const target = savedProject(room);
  if (!target || room.state !== 'dug') return '';
  const fitting = sim.jobs?.find(j => j.type==='fit' && j.excavationId===room.id && j.status!=='done');
  if (fitting) return `<p class="dig-project ok">${label('v2DigFitting',{name:tr(fitting.roomType)})}</p>`;
  return `<button type="button" class="wide project-prepare" data-action="prepare-fit"
    data-room="${room.id}">${label('v2DigFitPlan',{name:tr(target.roomType)})}</button>`;
}

export function projectReading(sim, preview, target) {
  if (!target || !preview.order || !preview.ok) return '';
  const room = preview.order;
  const spec = target.work && workFor(target.roomType);
  let issue = spec ? workGeometryError(room, spec) : null;
  if (room.w < target.w || room.h < target.h) issue = 'workMoreSpace';
  else if (target.roomType === 'well' && !aquiferPreviewHint(sim, room, { visibleOnly: true })) issue = 'workNoContact';
  else if (!issue && spec && preview.ratio > STRUCTURE.STABLE_RATIO) issue = 'workNeedStable';
  const name = tr(spec ? 'workName_' + spec.roomType : target.roomType);
  return `<div class="dig-project ${issue ? 'warn' : 'ok'}">
    <strong>${label('workTarget', {name})}</strong>
    <span>${label(issue ?? 'workScaleReady',spec || target)}</span></div>`;
}

export function digPanel(sim, preview, dimensions, site = false, target = null) {
  const context = preview.partial ? 'v2DigPartial' : preview.combined ? 'v2DigAll' : 'v2DigDrawing';
  const heading = `<div class="dig-title"><strong>${label(context)}</strong><span>${escape(dimensions)}</span></div>`;
  if (!preview.ok) return `<div class="dig-reading">${heading}${invalidSize(preview)}</div>`;
  return `<section class="dig-reading" data-dig-forecast="${site ? 'site' : 'drawing'}">
    ${site ? progress(preview) : ''}${heading}${projectReading(sim, preview, target)}${loadMeter(preview)}
    ${reasons(preview)}${neighbors(sim, preview, site)}
    <div class="dig-logistics">${access(preview)}${costs(preview, site)}</div>
    ${options(preview, site)}${survey(sim, preview)}
  </section>`;
}

export function impactLine(forecast) {
  return forecast ? line('v2DigImpact', { status: tr(level(forecast.color)), ratio: number(forecast.ratio) }, `dig-impact ${forecast.color}`) : '';
}

// Keep the regular right-hand dock unless the drawing would pass under it.
// The second location leaves the construction menu and its scroll bar clear.
export function placeDigPanel(root, game, rect) {
  if (!root.classList?.toggle || !game.camera?.view || !rect) return;
  const view = game.camera.view();
  const scale = (game.m6Shell?.textScale ?? 100) / 100;
  const left = view.sx(rect.x);
  const right = view.sx(rect.x + rect.w);
  const panelWidth = 310 * scale;
  const margin = Math.max(75, 2 * view.cellSize);
  const obstructed = right + margin > view.width - panelWidth - 12 * scale && left < view.width;
  const free = left - margin > 291 * scale + panelWidth;
  root.classList.toggle('dig-clear-right', obstructed && free);
}
