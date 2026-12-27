import { TIME, WORK } from '../data/balance.js';
import { EXODUS, RADIATION } from '../data/surface.js';
import { DEPARTURE_DELAYS, SUPPLY_FORECAST_DAYS } from '../data/v2Exodus.js';
import { tr } from '../data/strings.fr.js';
import { kitCraftShortfall, kitStatus, projectFirstYear } from '../sim/exodus.js';
import { firstDeathlessTick, firstSupplyWindow, firstYearNeeds } from '../sim/v2Exodus.js';
import { resourceTotals, roomStock } from '../sim/resources.js';
import { calendarDate } from './models.js';
import { formatDose, formatNumber, formatTemperature } from './tooltips.js';

const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[character]));
const int = (value) => formatNumber(value, true);
const t = (key, values) => escape(tr(key, values));
const DAY = TIME.TICKS_PER_DAY;
const MONTH = EXODUS.DAYS_PER_MONTH;
const MINIMUM = EXODUS.KIT_REQUIREMENTS;
const time = (tick) => [Math.floor(tick % DAY / TIME.TICKS_PER_HOUR), tick % TIME.TICKS_PER_HOUR]
  .map((part) => String(part).padStart(2, '0')).join(':');
const amounts = (kit) => ({ food: int(kit.food ?? 0), fuel: int(kit.fuel ?? 0) });

function packedMinimum(sim) {
  return Object.fromEntries(Object.entries(MINIMUM).map(([resource, minimum]) =>
    [resource, Math.max(minimum, sim.exodus?.kit?.[resource] ?? 0)]));
}

function validAmount(value, minimum) {
  return Number.isSafeInteger(value) && value >= minimum;
}

function activeDepot(sim, depotId) {
  const depots = sim.excavations.filter((room) => room.roomType === 'exodusDepot' && room.state === 'fitted');
  return depots.find((depot) => depot.id === depotId) ?? depots.find((depot) => !depot.disabled) ?? depots[0];
}

function departureTick(now, days) {
  return days === 0 ? now : (Math.floor(now / DAY) + days) * DAY;
}

function supplyBalance(projection) {
  const needs = firstYearNeeds(projection);
  const kit = projection.startingKit;
  const gap = { food: Math.max(0, needs.food - kit.food), fuel: Math.max(0, needs.fuel - kit.fuel) };
  return { needs, gap, supplied: gap.food === 0 && gap.fuel === 0 };
}

function departure(sim, tick, kit) {
  const projection = projectFirstYear({ ...sim, tick, exodus: { ...sim.exodus, kit } });
  return { tick, projection, ...supplyBalance(projection) };
}

// The same physical delivery rules as requestRoomResources. Display the
// hauling buffer separately from the price of the kit, which is not increased.
function deliveryBuffer(sim, requirements, depot, reserve) {
  const local = roomStock(sim, depot)?.resources ?? {};
  const protectedLoad = (resource, amount) => requirements[resource] > MINIMUM[resource]
    && (local[resource] ?? 0) < requirements[resource] ? amount + WORK.CARRY_CAPACITY : 0;
  return {
    food: protectedLoad('food', reserve.food),
    fuel: protectedLoad('fuel', reserve.fuel),
  };
}

/** Everything is hypothetical until the player explicitly submits a kitCraft
 * order. In particular there is no exodusPreview order for a future date. */
export function exodusPlan(sim, { depotId, food, fuel, selectedTick = sim.tick } = {}) {
  const minimum = packedMinimum(sim);
  const kit = { ...minimum, food: food ?? minimum.food, fuel: fuel ?? minimum.fuel };
  if (!Number.isSafeInteger(selectedTick) || selectedTick < sim.tick || selectedTick > sim.tick + SUPPLY_FORECAST_DAYS * DAY) {
    return { minimum, invalid: 'exoInvalidDate' };
  }
  if (!validAmount(kit.food, minimum.food) || !validAmount(kit.fuel, minimum.fuel)) return { minimum, invalid: 'exoInput' };
  const window = firstSupplyWindow(sim, kit);
  const options = DEPARTURE_DELAYS.map((days) => ({
    tick: departureTick(sim.tick, days),
    title: days ? tr('exoLater', { days }) : tr('exoToday'),
  }));
  // A no-death draw can be much earlier than the first supplied year. Make
  // that exact departure selectable so its shortfall can be covered in place.
  if (!window || window.tick > sim.tick) {
    const until = window ? window.tick - 1 : sim.tick + SUPPLY_FORECAST_DAYS * DAY;
    const lucky = firstDeathlessTick(sim, kit, sim.tick, until);
    if (lucky !== null && !options.some((entry) => entry.tick === lucky)) {
      options.push({ tick: lucky, title: tr('exoLucky') });
    }
  }
  if (window && !options.some((entry) => entry.tick === window.tick)) options.push({ tick: window.tick, title: tr('exoWindow') });
  // Keep the selected date when a new kit shifts the first supplied window.
  if (!options.some((entry) => entry.tick === selectedTick)) options.push({ tick: selectedTick, title: tr('exoKeepDate') });
  const dates = options.sort((a, b) => a.tick - b.tick).map(({ tick, title }) => ({ title, ...departure(sim, tick, kit) }));
  const selected = dates.find((entry) => entry.tick === selectedTick);
  const status = kitStatus(sim);
  const depot = activeDepot(sim, depotId);
  const order = { type: 'kitCraft', excavationId: depot?.id, food: kit.food, fuel: kit.fuel };
  const { requirements, missing } = kitCraftShortfall(sim, order);
  const stocks = resourceTotals(sim);
  const remaining = {
    food: Math.floor((stocks.food ?? 0) - (requirements.food ?? 0)),
    fuel: Math.floor((stocks.fuel ?? 0) - (requirements.fuel ?? 0)),
  };
  // Small supplements do not require the hauling buffer. Show their effect
  // on the shelter independently, including stock already in the depot.
  const living = sim.colonists.filter(c => !c.dead && c.health > 0).length;
  const reserve = { food: living * EXODUS.COLONY_FOOD_BUFFER_DAYS, fuel: EXODUS.COLONY_FUEL_BUFFER };
  const low = Object.fromEntries(Object.entries(reserve)
    .filter(([key, target]) => requirements[key] > 0 && remaining[key] < target));
  const buffer = deliveryBuffer(sim, requirements, depot, reserve);
  const blocker = status.craft ? 'exoInProgress' : !Object.keys(requirements).length ? 'exoReady'
    : !depot ? 'exoDepot' : depot.disabled ? 'exoInactive' : Object.keys(missing).length ? 'exoMissing' : null;
  return {
    minimum, kit, window, dates, selected, status, depot, requirements, missing, remaining, buffer, low, blocker,
    order: blocker ? null : order,
  };
}

export function dateLabel(tick, language) {
  const date = tr('date', calendarDate(tick), language);
  return tr('exoCalendarTime', { date, time: time(tick) }, language);
}

function windowLabel(window) {
  if (!window) return t('exoDateNone', { days: int(SUPPLY_FORECAST_DAYS) });
  if (window.throughTick === null) return t('exoDateOpen', { from: dateLabel(window.tick) });
  if (window.throughTick === window.tick) return t('exoDateOnly', { date: dateLabel(window.tick) });
  return t('exoDateRange', { from: dateLabel(window.tick), to: dateLabel(window.throughTick) });
}

function quantities({ food, fuel }) {
  return [food > 0 ? tr('exoFoodQuantity', { food: int(food) }) : '',
    fuel > 0 ? tr('exoFuelQuantity', { fuel: int(fuel) }) : ''].filter(Boolean).join(tr('exoSeparated'));
}

function gapLabel({ supplied, gap }) {
  return `<p class="${supplied ? 'exo-supplied' : 'exo-short'}">${supplied ? t('exoEnough') : t('exoGap', { items: quantities(gap) })}</p>`;
}

export function exactSupplyGap(projection) {
  if (!projection.startingKit || projection.seedHarvestDay === undefined || !projection.firstYear?.months) return '';
  return gapLabel(supplyBalance(projection));
}

export function depotDeliveries(sim, craft) {
  if (!craft?.requirements || craft.reservedResources) return '';
  const depot = sim.excavations.find((room) => room.id === craft.excavationId);
  const delivered = roomStock(sim, depot)?.resources ?? {};
  const items = Object.entries(craft.requirements).map(([key, target]) => {
    const ready = Math.min(target, Math.floor(delivered[key] ?? 0));
    const percent = Math.floor(100 * ready / Math.max(1, target));
    return `<li style="--exo-ready:${percent}%"><span>${t(key)}</span><strong>${int(ready)} / ${int(target)}</strong></li>`;
  }).join('');
  return `<h4>${t('exoDelivered')}</h4><ul class="m4-costs" data-exo-delivery>${items}</ul>`;
}

function supplies(items) {
  return Object.entries(items).map(([resource, amount]) => `${tr(resource)} × ${int(Math.ceil(amount))}`).join(' · ');
}

function dateButtons(plan) {
  return plan.dates.map(({ tick, title, projection: p, supplied }) => {
    const outcome = p.living < p.startingLiving ? t('exoLosses', { hunger: p.starvationDeaths, cold: p.coldDeaths })
      : t(supplied ? 'exoNoLoss' : 'exoRisk');
    return `<button type="button" class="exo-date" data-m4-action="planDate" data-plan-tick="${tick}"
        aria-pressed="${tick === plan.selected.tick}" data-supplied="${supplied}">
      <strong>${escape(title)}</strong><small>${escape(dateLabel(tick))}</small>
      <b>${t('exoLiving', { living: p.living, total: p.startingLiving })}</b>
      <span>${t('exoHealthy', { healthy: p.healthy, threshold:RADIATION.HEALTHY_MAX_MSV })}</span><small>${outcome}</small>
    </button>`;
  }).join('');
}

export function exodusSurvivalStrip(projection) {
  if (!projection.firstYear?.months?.length) return '';
  return `<div class="exo-living" role="group" aria-label="${t('exoSurvival')}">
    ${projection.firstYear.months.map((month, index) => {
      const living = month.living ?? month.survivors ?? 0;
      const height = Math.round(living * 100 / Math.max(1, projection.startingLiving ?? living));
      const status = month.starvationDeaths || month.coldDeaths ? 'loss'
        : month.foodConsumed < month.foodRequired || month.fuelConsumed < month.fuelRequired ? 'short' : 'safe';
      const info = t('exoMonth', { month: index + 1, living, food: int(month.foodEnd ?? 0), fuel: int(month.fuelEnd ?? 0) });
      return `<span role="img" aria-label="${info}" title="${info}" data-state="${status}">
        <i style="height:${height}%"></i><b>${int(living)}</b></span>`;
    }).join('')}
  </div>`;
}

function coverage(consumed, required) {
  if (!Number.isFinite(required) || !Number.isFinite(consumed) || required === 0) return t('noHarvestThisMonth');
  return `<span class="${consumed < required ? 'exo-short' : ''}">${int(consumed)} / ${int(required)}</span>`;
}

export function exodusMonthsTable(preview) {
  const months = preview.firstYear?.months ?? [];
  if (!months.length) return '';
  const value = (entry, ...keys) => {
    for (const key of keys) if (entry[key] !== undefined && entry[key] !== null) return entry[key];
    return null;
  };
  const number = (value) => value === null ? t('unknown') : int(value);
  return `<div class="exo-ledger" tabindex="0" role="region" aria-label="${t('firstYearMonths')}">
    <table class="m4-year-projection"><thead><tr>
      ${['month', 'temperature', 'harvest', 'exoFoodStock', 'exoFuelStock', 'exoHungerDeaths', 'exoColdDeaths', 'living']
        .map((key) => `<th scope="col">${t(key)}</th>`).join('')}
    </tr></thead><tbody>${months.map((entry, index) => {
      const month = value(entry, 'month') ?? index + 1;
      const temp = value(entry, 'temperature', 'averageTemperature');
      const harvest = value(entry, 'harvest', 'harvestAvailable')
        ?? (preview.firstHarvestMonth != null && month === preview.firstHarvestMonth);
      const crop = entry.harvestFood > 0 ? `+${int(entry.harvestFood)}` : t(harvest ? 'harvestPossible' : 'noHarvestThisMonth');
      return `<tr><th>${t('monthNumber', { month })}</th><td>${temp === null ? t('unknown') : formatTemperature(temp)} °C</td>
        <td>${crop}</td><td>${coverage(entry.foodConsumed, entry.foodRequired)}</td>
        <td>${coverage(entry.fuelConsumed, entry.fuelRequired)}</td>
        <td>${number(value(entry, 'starvationDeaths'))}</td><td>${number(value(entry, 'coldDeaths'))}</td>
        <td>${number(value(entry, 'living', 'survivors'))}</td></tr>`;
    }).join('')}</tbody></table>
  </div><p class="exo-note">${t('exoLedger')}</p>`;
}

function provisionReadout(plan) {
  const { selected: { projection: p, needs, tick } } = plan;
  const harvest = p.seedHarvestDay === null ? t('exoNoHarvest')
    : p.firstHarvestMonth === null ? t('exoHarvestLost', { day: p.seedHarvestDay })
      : t('exoHarvest', { day: p.seedHarvestDay, food: int(p.firstYear.months.reduce((sum, m) => sum + m.harvestFood, 0)) });
  return `<section class="exo-result">
    <h3>${escape(dateLabel(tick))}</h3>
    <p class="exo-needs">${t('exoGoal', amounts(needs))}</p>
    ${gapLabel(plan.selected)}
    <p class="exo-meta"><span>${harvest}</span>
      <span>${t('exoCold', { count: p.firstYear.months.filter((m) => m.fuelRequired > 0).length })}</span>
      <span>${t('exoDose', { dose: formatDose(p.averageFirstYearDose) })}</span></p>
    <p class="exo-note">${t('exoLeft', amounts(p.remainingKit))}</p>
    <div class="exo-strip"><span>${t('exoMonthLegend')}</span>${exodusSurvivalStrip(p)}</div>
    <details class="exo-details"><summary>${t('exoMonths')}</summary>${exodusMonthsTable(p)}</details>
  </section>`;
}

function packReadout(plan) {
  const { requirements, blocker, missing, buffer, remaining, low, status } = plan;
  const essentials = Object.fromEntries(Object.entries(requirements).filter(([key]) => !['food', 'fuel'].includes(key)));
  const needsBuffer = remaining.food < buffer.food || remaining.fuel < buffer.fuel;
  return `<section class="exo-cargo">
    <div>${!status.craft && blocker !== 'exoReady' ? `
      <strong>${t('exoTake', amounts(requirements))}</strong>
      ${Object.keys(essentials).length ? `<p class="exo-note">${t('exoPackCost', { items: supplies(essentials) })}</p>` : ''}
      ${Object.keys(missing).length ? `<p class="exo-short">${t('exoMissing', { items: supplies(missing) })}</p>`
        : `<p class="exo-note">${t('exoBalance', amounts(remaining))}</p>
          ${needsBuffer ? `<p class="exo-short">${t('exoBuffer', { items: quantities(buffer) })}</p>`
            : Object.keys(low).length ? `<p class="exo-short">${t('exoShelterLow', { items: quantities(low) })}</p>` : ''}`}` : ''}
      ${blocker && blocker !== 'exoMissing' ? `<p class="${blocker === 'exoReady' ? 'exo-supplied' : 'exo-short'}">${t(blocker)}</p>` : ''}
    </div>
    <button type="button" class="primary" data-m4-action="planCraft" ${blocker ? 'disabled' : ''}>
      ${t(status.complete ? 'exoTopUp' : 'exoCraft')}</button>
  </section>`;
}

function results(plan) {
  if (plan.invalid) return `<p role="alert" class="exo-short">${t(plan.invalid, { ...amounts(plan.minimum), days: int(SUPPLY_FORECAST_DAYS) })}</p>`;
  return `<div class="exo-dates">${dateButtons(plan)}</div>
    <p class="exo-note exo-window">${windowLabel(plan.window)}</p>
    ${provisionReadout(plan)}${packReadout(plan)}`;
}

/** Local, temporary state of the paused planner. The game only receives the
 * resulting real order. Saving never persists a hypothetical departure. */
export class ExodusPlanner {
  constructor(sim, depotId) {
    this.sim = sim;
    this.depotId = depotId;
    this.selectedTick = sim.tick;
    this.delay = 0;
    const minimum = packedMinimum(sim);
    const pending = sim.exodus.craft?.requirements;
    this.food = Math.max(minimum.food, (sim.exodus.kit.food ?? 0) + (pending?.food ?? 0));
    this.fuel = Math.max(minimum.fuel, (sim.exodus.kit.fuel ?? 0) + (pending?.fuel ?? 0));
    this.plan = exodusPlan(sim, this);
    this.lastNeeds = this.plan.selected.needs;
  }

  markup() {
    const count = this.sim.colonists.filter((person) => person.health > 0 && !person.dead).length;
    const minimum = this.plan.minimum;
    const amountField = (resource, label) => `<label>${t(label)}<input type="number" step="1" required
      data-exo-field="${resource}" min="${minimum[resource]}" value="${this[resource]}" inputmode="numeric"></label>`;
    return `<div class="panel-heading"><div><span class="eyebrow">${t('exoScenario')}</span>
      <h2>${t('exoTitle')}</h2></div>
      <button type="button" class="icon-button" data-m4-action="closeModal" aria-label="${t('close')}">×</button></div>
      <p class="exo-scope">${t('exoScope', { count, x: this.sim.radiation.selectedX })}</p>
      <p class="exo-note">${t('exoAssumption')}</p>
      <div class="exo-fields">${amountField('food', 'exoFood')}${amountField('fuel', 'exoFuel')}
        <label>${t('exoDelay')}<input type="number" step="1" required min="0" max="${SUPPLY_FORECAST_DAYS}"
          data-exo-field="delay" value="${this.delay}" inputmode="numeric"></label>
        <div class="exo-presets">
          <button type="button" data-m4-action="planMinimum">${t('exoMinimum')}</button>
          <button type="button" data-m4-action="planYear">${t('exoFullYear')}</button>
          <button type="button" data-m4-action="planMatch">${t('exoMatch')}</button>
        </div>
      </div>
      <p class="exo-note">${t('exoLimits', amounts(minimum))}</p>
      <div data-exo-results>${results(this.plan)}</div>
      <div class="m4-dialog-actions"><button type="button" data-m4-action="closeModal">${t('close')}</button>
        <button type="button" data-m4-action="exodusPreview">${t('exoActual')}</button></div>`;
  }

  update(root, focusTick = null) {
    this.plan = exodusPlan(this.sim, this);
    if (this.plan.selected) this.lastNeeds = this.plan.selected.needs;
    const target = root?.querySelector?.('[data-exo-results]');
    if (!target) return;
    const expanded = target.querySelector('details')?.open;
    target.innerHTML = results(this.plan);
    if (expanded && target.querySelector('details')) target.querySelector('details').open = true;
    if (focusTick !== null) target.querySelector(`[data-plan-tick="${focusTick}"]`)?.focus({ preventScroll: true });
  }

  input(root, target) {
    const name = target.dataset.exoField;
    if (!['food', 'fuel', 'delay'].includes(name)) return;
    this[name] = target.valueAsNumber;
    if (name === 'delay') this.selectedTick = validAmount(this.delay, 0) ? departureTick(this.sim.tick, this.delay) : NaN;
    this.update(root);
  }

  choose(root, action, button) {
    if (action === 'planDate') {
      const tick = Number(button.dataset.planTick);
      if (!this.plan.dates?.some((choice) => choice.tick === tick)) return false;
      this.selectedTick = tick;
      this.delay = Math.floor(tick / DAY) - Math.floor(this.sim.tick / DAY);
      const delay = root?.querySelector?.('[data-exo-field="delay"]');
      if (delay) delay.value = String(this.delay);
      this.update(root, tick);
      return true;
    }
    if (!['planMinimum', 'planMatch', 'planYear'].includes(action)) return false;
    const { minimum } = this.plan;
    const needs = this.plan.invalid === 'exoInput' ? departure(this.sim, this.selectedTick, minimum).needs : this.lastNeeds;
    const people = this.sim.colonists.filter((person) => person.health > 0 && !person.dead).length;
    const year = people * EXODUS.FOOD_PER_COLONIST_DAY * EXODUS.FIRST_YEAR_MONTHS * MONTH;
    this.food = Math.max(minimum.food, action === 'planMinimum' ? 0 : action === 'planYear' ? year : needs.food);
    this.fuel = Math.max(minimum.fuel, action === 'planMinimum' ? 0 : needs.fuel);
    for (const name of ['food', 'fuel']) {
      const input = root?.querySelector?.(`[data-exo-field="${name}"]`);
      if (input) input.value = String(this[name]);
    }
    this.update(root);
    return true;
  }
}
