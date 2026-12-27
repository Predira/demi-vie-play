import { WORLD } from '../data/balance.js';
import { tr } from '../data/strings.fr.js';

const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const earth=WORLD.SURFACE_Y;
const glow=['#8de1dc','#ffd084','#ff8d78'];

// Vertical distance always stays to scale. A deep shelter is widened on the
// sheet so that even a one metre shaft remains visible and selectable.
export function surveyFrame(model,width,height) {
  const {all}=model;
  const left=Math.max(0,Math.floor(Math.min(WORLD.WIDTH/2-9,...all.map(r=>r.x)))-5);
  const right=Math.min(WORLD.WIDTH,Math.ceil(Math.max(WORLD.WIDTH/2+9,...all.map(r=>r.x+r.w)))+5);
  const top=46,bottom=height-22;
  const depth=Math.max(25,model.depth+3);
  const dx=(width-64)/(right-left),dy=(bottom-top)/depth;
  const x=col=>49+(col-left)*dx;
  const y=row=>top+(row-earth)*dy;
  const box=item=>{
    if(item.type==='colonist') {
      return {x:x(item.x+.5),y:Math.max(top-7,y(item.y+.5)),w:0,h:0};
    }
    return {x:x(item.x),y:y(item.y),w:Math.max(1.7,item.w*dx),h:Math.max(2,item.h*dy)};
  };
  return {x,y,dx,dy,box,width,height,left,right,top,bottom,depth};
}

export function surveyHit(frame,items,x,y) {
  let nearest=null,best=Infinity;
  for(const item of items) {
    const b=frame.box(item);
    const dx=Math.abs(x-b.x-b.w/2),dy=Math.abs(y-b.y-b.h/2);
    const dist=Math.hypot(Math.max(0,dx-b.w/2),Math.max(0,dy-b.h/2));
    if (dist>(item.type==='colonist'?10:5))continue;
    const score=dist+Math.hypot(dx,dy)/2000;
    if (score<best) { best=score;nearest=item; }
  }
  return nearest;
}

function background(ctx,f){
  const {width:w,height:h,x,y,top,bottom,depth,left,right}=f;
  const sky=ctx.createLinearGradient(0,0,0,h);
  sky.addColorStop(0,'#1c344d');
  sky.addColorStop(top/h,'#5e544b');
  sky.addColorStop(top/h,'#14283b');
  sky.addColorStop(1,'#0b1725');
  ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
  // A small skyline and a broken horizon at the level of the hatch.
  ctx.fillStyle='#edb96f';ctx.beginPath();ctx.arc(w*.81,top-11,6,0,2*Math.PI);ctx.fill();
  ctx.fillStyle='#1a2c39';
  for(let i=0;i<36;i++){
    const u=i/35,level=3+Math.floor(Math.sin(i*17.53)**4*(i<24?10:4));
    ctx.fillRect(u*w,top-level,w/33,level);
  }
  ctx.strokeStyle='#dec396';ctx.lineWidth=1;
  ctx.beginPath();ctx.moveTo(46,top);ctx.lineTo(w-7,top);ctx.stroke();
  const interval=[2,5,10,20,25,50,100].find(d=>d*f.dy>=32)??100;
  const unit=Math.max(1,Math.floor(interval/5));
  ctx.beginPath();ctx.strokeStyle='#688ab623';
  const skip=f.dx>=9?1:f.dx>=4?2:5;
  for(let i=left;i<=right;i+=skip){ctx.moveTo(x(i),top);ctx.lineTo(x(i),bottom);}
  for(let i=unit;i<=depth;i+=unit){ctx.moveTo(49,y(earth+i));ctx.lineTo(w-15,y(earth+i));}
  ctx.stroke();
  ctx.font='11px system-ui';ctx.textAlign='right';ctx.fillStyle='#abd0ed';
  for(let i=0;i<=depth;i+=interval){
    const row=y(earth+i);
    ctx.strokeStyle='#9fbadd62';ctx.beginPath();
    ctx.moveTo(40,row);ctx.lineTo(46,row);ctx.moveTo(46,row);ctx.lineTo(w-10,row);ctx.stroke();
    ctx.fillText(tr('surveyDepth',{depth:i}),35,row+4);
  }
}

function room(ctx,box,item,selected){
  const {x,y,w,h}=box;
  const fill=item.rubble?'#6a6161':item.level===2?'#923c39':item.level===1?'#80562e':
    item.planned?'#192e47':item.kind==='room'?'#21535d':'#2e465d';
  const ink=selected?'#fff5cf':item.level?glow[item.level]:item.planned?'#a1caff':
    item.kind==='room'?glow[0]:'#91bbd1';
  ctx.save();
  ctx.fillStyle=fill;
  ctx.strokeStyle=ink;
  ctx.lineWidth=selected?2:1;
  if(item.planned)ctx.setLineDash([3,3]);
  ctx.beginPath();ctx.roundRect(x,y,w,h,Math.min(h/4,w/4,2));
  ctx.fill();ctx.stroke();ctx.clip();ctx.setLineDash([]);
  if (item.kind==='shaft' && w>3){
    ctx.strokeStyle=ink+'8a';ctx.beginPath();
    for(let i=y+3;i<y+h;i+=4){ctx.moveTo(x,i);ctx.lineTo(x+w,i);}
    ctx.stroke();
  }else if (item.kind==='room' && w>=18 && h>=13 && !item.planned){
    ctx.fillStyle=ink+'6a';ctx.fillRect(x+3,y+h-5,w-6,2);
    for(let i=x+5;i<x+w-4;i+=8)ctx.fillRect(i,y+3,3,2);
  }
  ctx.restore();
}

function marker(ctx,box,item,active){
  const {x,y,w,h}=box;
  const cx=x+w/2,cy=y+h/2;
  ctx.save();
  if (active){
    ctx.strokeStyle='#ffdc90';ctx.lineWidth=1.5;
    const offset=Math.max(6,Math.min(11,h/2+4));
    ctx.beginPath();ctx.arc(cx,cy,offset,0,2*Math.PI);ctx.stroke();
    ctx.strokeStyle='#ffdc9075';ctx.setLineDash([4,3]);
    ctx.beginPath();ctx.moveTo(46,cy);ctx.lineTo(cx-offset,cy);ctx.stroke();ctx.setLineDash([]);
  }
  if (item.type==='colonist'||item.level>0){
    ctx.fillStyle=item.level?glow[item.level]:'#fff2c7';
    ctx.strokeStyle='#112334';ctx.lineWidth=1.2;
    ctx.beginPath();
    if(item.type==='colonist') ctx.arc(cx,cy,active?4:2.6,0,2*Math.PI);
    else {ctx.moveTo(cx,cy-5);ctx.lineTo(cx+5,cy);ctx.lineTo(cx,cy+5);ctx.lineTo(cx-5,cy);ctx.closePath();}
    ctx.fill();ctx.stroke();
  }
  ctx.restore();
}

export function paintSurvey(canvas,model,camera,items,active) {
  const w=Math.max(188,canvas.clientWidth),h=Math.max(180,canvas.clientHeight);
  const scale=clamp(globalThis.devicePixelRatio || 1,1,2);
  canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
  const ctx=canvas.getContext('2d');
  ctx.scale(scale,scale);
  const frame=surveyFrame(model,w,h);
  background(ctx,frame);
  const {x,y,box,top,bottom}=frame;
  const live=new Set(items);
  const residents=items.some(i=>i.type==='colonist');
  ctx.save();
  ctx.beginPath();ctx.rect(46,top-12,w-52,bottom-top+24);ctx.clip();
  const z=camera.zoom,cell=camera.cellSize(z);
  const left=x(camera.x-camera.width/2/cell);
  const above=y(camera.y+(camera.hudHeight-camera.height/2)/cell);
  const width=frame.dx*camera.width/cell, height=frame.dy*(camera.height-camera.hudHeight)/cell;
  ctx.fillStyle='#a1cbff0d';ctx.fillRect(left,above,width,height);
  for(const item of model.rooms){
    ctx.globalAlpha=live.has(item) ? 1 : residents ? .64 : .3;
    room(ctx,box(item),item,active===item);
  }
  ctx.globalAlpha=1;
  ctx.strokeStyle='#b9daf1a8';ctx.setLineDash([5,4]);
  const x1=Math.max(47,left),x2=Math.min(w-8,left+width);
  const y1=Math.max(top-7,above),y2=Math.min(bottom+8,above+height);
  if(x2>x1 && y2>y1)ctx.strokeRect(x1,y1,x2-x1,y2-y1);
  ctx.setLineDash([]);
  for(const item of model.people){
    if(residents&&!live.has(item))continue;
    marker(ctx,box(item),item,false);
  }
  for(const item of model.rooms)if(live.has(item)&&item.level)marker(ctx,box(item),item,false);
  if(active) {
    if(active.type==='excavation')room(ctx,box(active),active,true);
    marker(ctx,box(active),active,true);
  }
  ctx.restore();
  return frame;
}
