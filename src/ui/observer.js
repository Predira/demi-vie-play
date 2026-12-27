import { CAMERA, WORLD } from '../data/balance.js';
import { DEFAULT_SPEED } from '../data/speeds.js';
import { tr } from '../data/strings.fr.js';
import { surveyModel } from './surveyModel.js';
import { hitTestColonist } from '../render/colonists.js';

export function observerAvailable(game) {
  const {ui,sim,m6Shell:shell} = game;
  return !shell?.titleVisible && !shell?.opening && !shell?.pauseVisible && !shell?.optionsVisible
    && !sim.emergency && !sim.exodus?.result && !sim.veillee?.session
    && !ui.m4Panels?.modal && !ui.m5Panels?.modal && !ui.m6Panels?.modal
    && !ui.m6Panels?.waterOpen && !ui.tokenBoard?.opened;
}

export function viewpoints(sim) {
  const {rooms,people,title} = surveyModel(sim);
  const initial = rooms.filter(item => item.kind === 'room' && sim.excavation(item.id)?.initial);
  const home = initial.length ? {
    x:Math.min(...initial.map(item=>item.x)), y:Math.min(...initial.map(item=>item.y)),
    right:Math.max(...initial.map(item=>item.x+item.w)), bottom:Math.max(...initial.map(item=>item.y+item.h)),
  } : null;
  const items = [{key:'surface',name:tr('watchHatch'),x:sim.surface?.hatch?.x ?? WORLD.WIDTH/2,
    y:WORLD.SURFACE_Y, w:1, h:0}];
  if (home) {
    items.unshift({key:'home',name:tr('watchHome'),x:home.x,y:home.y,w:home.right-home.x,h:home.bottom-home.y});
    items.push({key:'entrance',name:tr('watchEntrance'),x:home.x,y:0,w:home.right-home.x,h:home.bottom+8});
  }
  for (const room of rooms) {
    if (!room.rubble && !room.planned) items.push({...room,group:'surveyRooms'});
  }
  for (const person of people.sort((a,b)=>a.id-b.id)) {
    if (sim.colonists.find(p => p.id===person.id)?.surfaceCrewId == null) items.push({...person,group:'surveyPeople'});
  }
  return {title,items};
}

export function frameSubject(camera,item,instant) {
  const height = camera.height / camera.baseCellSize();
  const zoom = item.key === 'surface' ? Math.min(CAMERA.MAX_ZOOM, height/(2*WORLD.SURFACE_Y))
    : Math.min(CAMERA.OBSERVER_ZOOM, WORLD.WIDTH/(item.w+6), height/(item.h+4));
  const x = item.x + item.w/2;
  const y = item.y + (item.type === 'colonist' ? -.35 : item.h/2);
  // Cut over long distances. A fast sweep through a hundred metres of stone
  // is disorienting and would schedule detail for each intervening floor.
  const cut = instant || Math.hypot(x-camera.x, y-camera.y) > camera.visibleHeight()*1.25;
  camera.targetZoom = Math.max(CAMERA.MIN_ZOOM, zoom);
  camera.focus(x,y,cut);
  if (cut) camera.zoom = camera.targetZoom;
  if (item.type === 'colonist') camera.follow(item.id);
}

function controls() {
  const button = (name,label,hint,icon) => `<button type="button" data-visit="${name}" title="${tr(hint ?? label)}"
    aria-label="${tr(label)}">${icon ?? tr(label)}</button>`;
  return `<div class="visit-caption"><span data-watch-time></span><strong data-watch-name></strong><span data-watch-action></span></div>
    <div class="visit-buttons">
      ${button('prev','watchPrevious',null,'‹')}
      <select aria-label="${tr('watchTarget')}" data-watch-select></select>
      ${button('next','watchNext',null,'›')}
      ${button('clock','watchPause')}
      ${button('save','watchPicture','watchSave')}
      ${button('hide','watchHide','watchAgain')}
      ${button('exit','watchEnd')}
    </div>`;
}

export class Observer {
  constructor(game) {
    this.game=game;
    this.active=false;
  }

  open() {
    const game=this.game;
    if (this.active || !observerAvailable(game) || game.input?.drawing) return;
    this.sim=game.sim;
    this.active=true;
    const c=game.camera;
    this.original={ x:c.targetX, y:c.targetY, zoom:c.targetZoom, tracked:c.trackedId, overlay:game.overlay };
    game.input.cancel();
    game.ui.hideTooltip();
    game.overlay='none';
    c.observing=true;
    c.follow(null);
    if (game.speed>DEFAULT_SPEED) game.setSpeed(DEFAULT_SPEED);
    this.shell=game.canvas.closest('#game-shell');
    this.shell.classList.add('observing');
    this.bar=document.createElement('section');
    this.bar.id='observer';
    this.bar.setAttribute('aria-label',tr('watchOpen'));
    this.bar.innerHTML=controls();
    this.shell.append(this.bar);
    this.select=this.bar.querySelector('select');
    this.bar.addEventListener('click',event=>{
      const action=event.target.closest('button')?.dataset.visit;
      if (action) this.command(action);
    });
    this.select.addEventListener('change',()=>this.go(this.select.value));
    game.syncViewport();
    this.tick=null;
    this.signature=null;
    this.subject=null;
    this.update();
    const sel=game.selection;
    const first=sel?.type==='colonist'?'p'+sel.id:sel?.type==='excavation'?'r'+sel.id:null;
    const choice=this.items.find(item=>item.key===first);
    this.go(choice?.key ?? (this.original.y>WORLD.SURFACE_Y+30?'free':this.items[0].key));
    game.canvas.focus({preventScroll:true});
  }

  update() {
    if (!this.active) return;
    const {game,sim}=this;
    if (game.sim!==sim || !observerAvailable(game)) return this.close(true);
    const c=game.camera;
    if (this.subject && (this.subject.type==='colonist' ? c.trackedId==null :
      (c.targetX!==this.framedX || c.targetY!==this.framedY || c.targetZoom!==this.framedZoom))) this.go('free');
    if (this.tick===sim.tick && this.speed===game.speed) return;
    this.tick=sim.tick;
    this.speed=game.speed;
    const {items,title}=viewpoints(sim);
    this.items=items;
    const signature=JSON.stringify(items.map(item=>[item.key,item.name]));
    if (signature!==this.signature) {
      this.select.replaceChildren(new Option(tr('watchMove'),'free'));
      let group=this.select;
      for (const item of items) {
        if (item.group && group.dataset.group!==item.group) {
          group=document.createElement('optgroup');
          group.dataset.group=item.group;
          group.label=tr(item.group);
          this.select.append(group);
        }
        group.append(new Option(item.name,item.key));
      }
      this.signature=signature;
    }
    this.bar.querySelector('[data-watch-time]').textContent=title;
    const clock=this.bar.querySelector('[data-visit=clock]');
    clock.textContent=tr(this.speed?'watchPause':'watchPlay');
    clock.title=clock.textContent;
    clock.setAttribute('aria-label',clock.textContent);
    this.subject=items.find(item=>item.key===this.subject?.key) ?? null;
    this.label();
  }

  label() {
    const item=this.subject;
    this.select.value=item?.key ?? 'free';
    this.bar.querySelector('[data-watch-name]').textContent=item?.name ?? tr('watchMove');
    this.bar.querySelector('[data-watch-action]').textContent=item?.type==='colonist'
      ? item.details : item?.patients ? item.depth+' · '+item.patients : item?.depth ?? tr('watchGuide');
  }

  go(key) {
    const c=this.game.camera;
    this.subject=this.items.find(item=>item.key===key) ?? null;
    if (this.subject) frameSubject(c,this.subject,this.game.options?.reduceMotion);
    else c.follow(null);
    this.framedX=c.targetX;
    this.framedY=c.targetY;
    this.framedZoom=c.targetZoom;
    this.label();
  }

  pick(point) {
    if (this.bar.hidden) return this.command('hide');
    const person=hitTestColonist(this.game,point);
    const item=person ? this.items.find(row=>row.key==='p'+person.id)
      : this.items.find(row=>row.type==='excavation' && point.x>=row.x && point.x<row.x+row.w && point.y>=row.y && point.y<row.y+row.h);
    if (item) this.go(item.key);
  }

  command(action) {
    if (action==='exit') return this.close();
    if (action==='prev' || action==='next') {
      const current=this.items.indexOf(this.subject);
      const n=this.items.length;
      const i=current<0 ? (action==='next'?0:n-1) : (current+(action==='next'?1:-1)+n)%n;
      this.go(this.items[i].key);
    }
    if (action==='hide') this.bar.hidden=!this.bar.hidden;
    if (action==='clock') this.game.setSpeed(this.game.speed ? 0 : DEFAULT_SPEED);
    if (action==='save') this.photo();
    this.game.canvas.focus({preventScroll:true});
  }

  photo() {
    const {game,sim}=this;
    const filename=tr('watchFilename',{seed:sim.seed,tick:sim.tick});
    game.canvas.toBlob(blob=>{
      if (!blob) return game.ui.toast('watchError');
      const url=URL.createObjectURL(blob);
      const a=document.createElement('a');
      a.href=url;
      a.download=filename;
      a.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    },'image/png');
  }

  close(interrupted=false) {
    const {game,original}=this;
    this.active=false;
    game.input.cancel();
    this.bar.remove();
    this.shell.classList.remove('observing');
    const c=game.camera;
    c.observing=false;
    if (game.sim===this.sim) {
      game.overlay=original.overlay;
      game.syncViewport();
      c.targetZoom=c.zoom=original.zoom;
      c.focus(original.x,original.y,true);
      if (original.tracked!=null) c.follow(original.tracked);
    }
    this.sim=this.items=this.subject=this.bar=this.select=null;
    game.ui.refreshOverlay?.();
    if (!interrupted) game.canvas.focus({preventScroll:true});
  }
}
