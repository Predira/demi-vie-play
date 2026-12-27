import { tr } from '../data/strings.fr.js';
import { CHAPTERS, objectiveDefinition } from '../data/objectives.js';
import { roomDefinition } from '../data/rooms.js';
import { chapterBook } from '../sim/objectives.js';
import { OBJECTIVE_ART } from '../render/m6-symbols.js';
import { drawObjectiveIcon } from '../../art/m6/notebook.js';
import { gameDialog, pauseForDialog } from './dialog.js';

export function goalRoom(id) {
  const objective = objectiveDefinition(id);
  if (!objective) return null;
  if (objective.condition.type === 'exodusDepot') return 'exodusDepot';
  return objective.condition.roomType ?? null;
}

export function activeGoalActions(model) {
  const room = roomDefinition(goalRoom(model.active));
  const project = room ? `<button type="button" class="wide" data-m6-action="planGoal" data-goal="${model.active}">${tr('chapterDraw', {room:tr(goalRoom(model.active)), width:room.minW, height:room.minH})}</button>` : '';
  return `<div class="chapter-actions">
    <button type="button" class="wide" data-m6-action="chapters">${tr('chapterOpen',model)}</button>
    ${project}</div>`;
}

function buttonMarkup(key, ids, active, selected, byId) {
  const done = ids.filter(id => byId.get(id).completed).length;
  return `<button type="button" data-page-key="${key}" aria-pressed="${selected === key}">
    <canvas width="96" height="96" data-goal-art="${ids[0]}" aria-hidden="true"></canvas>
    <span>${tr('chapter_' + key)}${active ? `<em>${tr('chapterActive')}</em>` : ''}</span>
    <small>${done}/${ids.length}</small></button>`;
}

function rowMarkup(book, item, index) {
  const current = item.id === book.active;
  const status = item.completed ? 'chapterDone' : item.ready ? 'chapterReady' : 'chapterNext';
  const canChoose = book.unlocked && !item.completed && !(current && book.chosen);
  const title = current && !book.chosen ? 'chapterSet' : 'chapterChoose';
  const reward = tr(item.reward.type === 'books' ? 'm6RewardBook' : 'm6RewardMorale', {value:item.reward.amount});
  return `<li class="${current ? 'active' : ''} ${item.completed ? 'done' : ''}">
    <canvas width="96" height="96" data-goal-art="${item.id}" aria-hidden="true"></canvas>
    <div><small>${String(index+1).padStart(2, '0')} · ${current ? tr('chapterActive')+' · ' : ''}${tr(status)}</small>
      <h3>${tr(item.textKey)}</h3>
      <p>${tr(item.completed ? item.donePhraseKey : item.hintKey)}</p>
      ${item.completed ? '' : `<span>${reward}</span>`}</div>
    ${canChoose ? `<button type="button" aria-label="${tr(title)} · ${tr(item.textKey)}" data-goal="${item.id}">${tr(title)}</button>` : ''}
  </li>`;
}

export function chapterPageMarkup(book, selected) {
  const byId = new Map(book.items.map(item => [item.id, item]));
  const page = CHAPTERS[selected].map(id => byId.get(id));
  return `<header><div><small>${tr('m6Notebook')} · ${tr('chapterTotal', book)}</small>
    <h2 id="chapter-title">${tr('chapterHeading')}</h2></div>
    <button type="button" data-book-close aria-label="${tr('close')}">×</button></header>
    <div class="book-leaves">
      <nav aria-label="${tr('chapterHeading')}">
        ${Object.entries(CHAPTERS).map(([key,ids]) => buttonMarkup(key, ids, key === book.chapter, selected, byId)).join('')}
        ${book.chosen ? '<button type="button" data-guide>'+tr('chapterAutomatic')+'</button>' : '<p>'+tr('chapterGuide')+'</p>'}
      </nav>
      <article><header><h2>${tr('chapter_'+selected)}</h2>
        <p>${tr(!book.active ? 'chapterAll' : book.unlocked ? 'chapterInstructions' : 'chapterLocked')}</p>
        ${book.unlocked && page.some(item => item.ready) ? '<p>'+tr('chapterAlready')+'</p>' : ''}
      </header>
      <ol>${page.map((item, index) => rowMarkup(book, item, index)).join('')}</ol>
      <p role="status"></p></article>
    </div>`;
}

export function openChapters(game) {
  if (game.sim.exodus?.result || game.sim.veillee?.session) return;
  const resume = pauseForDialog(game);
  const book = chapterBook(game.sim);
  const close = () => {
    el.close();
    el.remove();
    resume(true, document.querySelector('[data-m6-action="chapters"]'));
  };
  const el = gameDialog('chapter-book', 'chapter-title', close);
  const render = (key, focus = false) => {
    el.innerHTML = chapterPageMarkup(book, key);
    for (const canvas of el.querySelectorAll('canvas[data-goal-art]')) {
      const ctx = canvas.getContext('2d');
      drawObjectiveIcon(ctx, OBJECTIVE_ART[canvas.dataset.goalArt], 0, 0, canvas.width);
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = getComputedStyle(canvas).color;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    if (focus) {
      el.querySelector('button[aria-pressed=true]').focus({ preventScroll:true });
      el.querySelector('article').scrollTop = 0;
    }
  };
  el.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.hasAttribute('data-book-close')) return close();
    if (button.dataset.pageKey) return render(button.dataset.pageKey, true);
    if (!button.dataset.goal && !button.hasAttribute('data-guide')) return;
    const result = game.apply({ type:'followChapter', objectiveId:button.dataset.goal ?? null });
    if (result.ok) close();
    else el.querySelector('[role=status]').textContent = tr(result.error);
  });
  render(book.chapter ?? Object.keys(CHAPTERS)[0]);
  el.showModal();
  el.querySelector('li.active')?.scrollIntoView({block:'nearest'});
}
