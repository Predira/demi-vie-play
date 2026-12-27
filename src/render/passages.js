import { WORLD } from '../data/balance.js';
import { tr } from '../data/strings.fr.js';

// Local metres. Repeated cable stays and a painted depth reference make
// the walk readable without implying pillars, lights or a fitted room.
function hash(x) {
  let n=Math.imul(x^0x16b8c2fa,0x45d9f3b);
  n=Math.imul(n^(n>>>16),0x45d9f3b);
  return ((n^(n>>>16))>>>0)/4294967296;
}

function stroke(ctx,color,width,x,y,u,v){
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();
  ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke();
}

function cable(ctx,x,y,length,slack,color,width){
  ctx.beginPath();ctx.moveTo(x,y);
  ctx.quadraticCurveTo(x+length*.5,y+slack,x+length,y);
  ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
}

function paintCut(ctx,w,h,coat,seed){
  const wet=coat==='waterproof';
  const face=ctx.createLinearGradient(0,0,0,h);
  face.addColorStop(0,'#1b241f');
  face.addColorStop(.24,wet?'#496467':'#625c4e');
  face.addColorStop(.67,wet?'#3b555a':'#514c40');
  face.addColorStop(1,'#192422');
  ctx.fillStyle=face;ctx.fillRect(0,0,w,h);
  if(wet) {
    // Folded seams on the tanking. Nothing here carries the ceiling.
    for(let i=0;i<w;i+=1.7){
      const offset=hash(seed+Math.floor(i))*h*.1;
      ctx.fillStyle=i%3.4<1?'#9cc0bc0d':'#08151411';ctx.fillRect(i,0,1.7,h);
      stroke(ctx,'#273b3f',.045,i,0,i,h-.15);
      stroke(ctx,'#789394',.023,i+.04,0,i+.04,h-.15);
      for(let j=.57;j<h-.4;j+=.55){
        ctx.fillStyle='#9bb4a8';ctx.fillRect(i+.06,j,.05,.05);
      }
      stroke(ctx,'#b8d3c60e',.12,i+.4,offset,i+1.15,h);
    }
    stroke(ctx,'#6b8c8a',.038,0,h*.63,w,h*.63);
    stroke(ctx,'#354241',.065,0,h*.65,w,h*.65);
  } else {
    ctx.fillStyle='#d5bc8d14';
    for(let i=0;i<w*3;i++){
      const u=hash(seed+i*9)*w,v=hash(seed+i*9+1)*h;
      const span=.1+hash(seed+i*9+2)*.7;
      ctx.beginPath();ctx.moveTo(u,v);ctx.lineTo(u+span,v-.06);
      ctx.lineTo(u+span*.72,v+.13);ctx.lineTo(u-.09,v+.09);ctx.fill();
    }
  }
  // Old safety paint breaks at the back wall's natural imperfections.
  const stripe=h*.57;
  ctx.fillStyle=wet?'#c19c60':'#bb975b';ctx.fillRect(0,stripe,w,.088);
  for(let i=0;i<w*4;i++){
    ctx.fillStyle=wet?'#485a56':'#61574a';
    ctx.fillRect(hash(seed+183+i)*w,stripe,.025+hash(seed+93+i)*.15,.095);
  }
  ctx.fillStyle='#18221f';ctx.fillRect(0,h-.23,w,.23);
  ctx.fillStyle='#988061';ctx.fillRect(0,h-.245,w,.056);
  for(let i=0;i<w;i+=.8){
    ctx.fillStyle='#574f3e';ctx.fillRect(i+.06,h-.176,.62,.08);
    ctx.fillStyle='#e3c28b';ctx.fillRect(i+.07,h-.24,.06,.055);
  }
}

function junction(ctx,x,y){
  ctx.fillStyle='#161d1c';ctx.fillRect(x-.17,y-.03,.46,.54);
  ctx.fillStyle='#78694e';ctx.fillRect(x-.14,y,.38,.43);
  ctx.fillStyle='#b89c6e';ctx.fillRect(x-.105,y+.04,.3,.06);
  for(let i=0;i<3;i++)stroke(ctx,'#362f29',.034,x-.07,y+.19+i*.068,x+.12,y+.19+i*.068);
  ctx.fillStyle='#c37e38';ctx.fillRect(x+.13,y+.28,.08,.08);
}

function marker(ctx,x,room,cell){
  const mid=room.h*.5;
  ctx.fillStyle='#25302f';ctx.fillRect(x-.82,mid-.32,1.64,.64);
  ctx.strokeStyle='#c1af86';ctx.lineWidth=.035;
  ctx.strokeRect(x-.78,mid-.29,1.56,.58);
  if(cell>=14 && ctx.fillText) {
    // Use whole font sizes to avoid rounding very small glyphs in a raster.
    ctx.save();ctx.translate(x,mid);ctx.scale(.01,.01);
    ctx.font='bold 47px monospace';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillStyle='#ffecc2';
    ctx.fillText(tr('surveyDepth',{depth:room.y-WORLD.SURFACE_Y}),0,2,144);
    ctx.restore();
  } else {
    for(let i=-1;i<=1;i++) stroke(ctx,'#e5bf7d',.12,x+i*.32-.09,mid+.15,x+i*.32+.09,mid-.15);
  }
}

export function paintPassage(ctx,room,cell,flooded) {
  const {w,h,x,y,coating}=room;
  if (room.kind!=='gallery' || room.state!=='dug')return;
  ctx.save();
  const seed=(x*241+y*359+room.id*97)|0;
  if (flooded)ctx.globalAlpha*=.56;
  paintCut(ctx,w,h,coating,seed);
  const ceiling=h*.116;
  const interval=4.5;
  const offset=-(x%interval);
  for(let u=offset;u<w;u+=interval){
    const slack=.24+.29*hash(seed+Math.floor(u));
    cable(ctx,u,ceiling+.055,interval,slack,'#101715',.14);
    cable(ctx,u,ceiling,interval,slack,'#b88c57',.06);
    cable(ctx,u,ceiling+.12,interval,slack*.78,'#9baca4',.038);
    if(u<0)continue;
    ctx.fillStyle='#222924';ctx.fillRect(u-.07,0,.14,ceiling+.26);
    ctx.fillStyle='#b2946a';ctx.fillRect(u-.095,ceiling+.18,.19,.075);
    if (cell>=10 && u+.4<w && hash(Math.floor(u*7)+seed)>.45) {
      stroke(ctx,'#252822',.08,u+.02,ceiling+.15,u+.02,h-.32);
      stroke(ctx,'#d7ad72',.029,u+.07,ceiling+.15,u+.07,h-.32);
      junction(ctx,u,h-.85);
    }
  }
  if(w>=3.5){
    // Align successive sections, even if a dig crossed an older gallery.
    const spacing=17;
    const start=1+((y*29+spacing-(x%spacing))%spacing);
    for(let u=start;u<=w-1;u+=spacing)marker(ctx,u,room,cell);
  }
  ctx.restore();
}

// Restitch only completed crossings that were painted over by a newer
// corridor. A ladder must never be shown in a planned or unopened shaft.
export function passageCrossing(shaft,gallery) {
  if (gallery.kind!=='gallery' || gallery.state!=='dug' || shaft.kind!=='shaft'
      || !['dug','fitted'].includes(shaft.state) || shaft.roomType==='elevator')return null;
  const x=shaft.x+shaft.w/2;
  const top=Math.max(shaft.y,gallery.y);
  const bottom=Math.min(shaft.y+shaft.h,gallery.y+gallery.h);
  if(top>=bottom || x<gallery.x || x>=gallery.x+gallery.w)return null;
  return {x,top,bottom};
}

export function paintJunction(ctx,view,crossing) {
  const c=view.cellSize;
  const {x,top,bottom}=crossing;
  const h=bottom-top;
  ctx.save();
  ctx.translate(view.sx(x),view.sy(top));ctx.scale(c,c);
  ctx.fillStyle='#0f1717ad';ctx.fillRect(-.44,0,.88,h);
  for(const sign of [-1,1]){
    stroke(ctx,'#161c1b',.15,sign*.24,0,sign*.24,h);
    stroke(ctx,'#c29a68',.07,sign*.24,0,sign*.24,h);
    for(const y of [.07,h-.07]){
      ctx.fillStyle='#8c856c';ctx.fillRect(sign*.38-.115,y-.045,.23,.09);
    }
  }
  for(let y=.14;y<h;y+=.34){
    stroke(ctx,'#0e1718',.105,-.24,y,.24,y);
    stroke(ctx,'#bc9c74',.057,-.24,y,.24,y);
  }
  ctx.restore();
}
