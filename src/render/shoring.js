import { tr } from '../data/strings.fr.js';

// The plan is drawn on its own sheet. X is shared by the beams, the
// column controls and the annotations, including for adjacent rooms.
export function shoringFrame(study) {
  const {rooms}=study;
  const left=Math.min(...rooms.map(r=>r.x)), right=Math.max(...rooms.map(r=>r.x+r.w));
  const halls=rooms.filter(room=>room.kind!=='shaft');
  const band=halls.length?halls:rooms;
  const top=Math.min(...band.map(r=>r.y)), bottom=Math.max(...band.map(r=>r.y+r.h));
  const cols=right-left;
  const width=Math.max(700,cols*38+48);
  const height=Math.max(202,Math.min(420,(bottom-top)*40+72));
  const step=Math.min(84,(width-48)/cols);
  const offset=(width-step*cols)/2;
  const x=col=>offset+step*(col-left);
  const y=row=>36+(height-55)*Math.max(0, Math.min(1,(row-top)/(bottom-top)));
  return {left,right,top,bottom,width,height,step,x,y};
}

function shell(ctx,room,a,b,t,f) {
  const rise=Math.min((b-a)*.16,(f-t)*.35);
  ctx.beginPath();
  ctx.moveTo(a,f);
  if(room.shape==='vault') {
    ctx.lineTo(a,t+rise);
    ctx.quadraticCurveTo((a+b)/2,t-rise,b,t+rise);
  } else if(room.shape==='round') {
    ctx.lineTo(a,t+rise);
    ctx.quadraticCurveTo(a,t,a+rise,t);
    ctx.lineTo(b-rise,t);
    ctx.quadraticCurveTo(b,t,b,t+rise);
  } else { ctx.lineTo(a,t); ctx.lineTo(b,t); }
  ctx.lineTo(b,f);
  ctx.closePath();
}

function beam(ctx,x,top,bottom,proposed) {
  const stroke=proposed?'#f7cd7e':'#8faebd';
  ctx.save();
  ctx.strokeStyle=stroke;
  ctx.lineWidth=1.6;
  ctx.fillStyle=proposed?'#d89c3b4a':'#59819989';
  ctx.fillRect(x-4,top,8,bottom-top);
  ctx.beginPath();
  for(const yy of [top,bottom]){
    ctx.moveTo(x-12,yy); ctx.lineTo(x+12,yy);
    ctx.moveTo(x-12,yy); ctx.lineTo(x,yy+(yy===top?1:-1)*15); ctx.lineTo(x+12,yy);
  }
  ctx.stroke();
  if(proposed) ctx.setLineDash([6,3]);
  ctx.strokeRect(x-4,top,8,bottom-top);
  ctx.restore();
}

export function paintShoring(canvas,study,trial,frame) {
  const {left,right,top,bottom,width:w,height:h,x,y,step}=frame;
  const scale=Math.min(2,globalThis.devicePixelRatio || 1);
  canvas.width=w*scale;
  canvas.height=h*scale;
  const ctx=canvas.getContext('2d');
  ctx.scale(scale,scale);
  const bg=ctx.createLinearGradient(0,0,w,h);
  bg.addColorStop(0,'#142d44');bg.addColorStop(1,'#0c1e30');
  ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
  ctx.lineWidth=.85;
  ctx.strokeStyle='#35577270';
  ctx.beginPath();
  for(let col=left;col<=right;col+=.5){ctx.moveTo(x(col),26);ctx.lineTo(x(col),h);}
  for(let row=top;row<=bottom;row+=.5){ctx.moveTo(0,y(row));ctx.lineTo(w,y(row));}
  ctx.stroke();
  ctx.save();
  ctx.strokeStyle='#55758b50';
  ctx.beginPath();
  for(let i=0;i<w+h;i+=9){ctx.moveTo(i,0);ctx.lineTo(i-h,h);}
  ctx.stroke();
  ctx.restore();
  const colors={green:'#78debf',yellow:'#ffd27e',red:'#ff917d'};
  for(const [i,room] of study.rooms.entries()){
    const color=colors[trial.after[i].color];
    const a=x(room.x)+1, b=x(room.x+room.w)-1;
    const t=y(room.y), f=y(room.y+room.h);
    ctx.save();
    shell(ctx,room,a,b,t,f);
    ctx.fillStyle='#0c2032';ctx.fill();
    ctx.fillStyle=color+'18';ctx.fill();
    ctx.strokeStyle=color;ctx.lineWidth=1.7;ctx.stroke();
    ctx.clip();
    ctx.lineWidth=1;ctx.strokeStyle='#6f9ab370';
    ctx.beginPath();
    for(let col=room.x+1;col<room.x+room.w;col++){
      ctx.moveTo(x(col),t);ctx.lineTo(x(col),f);
    }
    ctx.stroke();
    if(room.kind==='shaft'){
      const mid=(a+b)/2;
      ctx.strokeStyle='#99b3c998';ctx.lineWidth=1.6;
      ctx.beginPath();ctx.rect(mid-9,t,18,f-t);
      for(let j=t+7;j<f;j+=10){ctx.moveTo(mid-9,j);ctx.lineTo(mid+9,j);}
      ctx.stroke();
    }
    for(const support of room.supports ?? []){
      if(support?.failed) continue;
      beam(ctx,x((support.x ?? support)+.5),t,f-4,false);
    }
    for(const mark of trial.posts){
      if(mark.roomId!==room.id) continue;
      const column=x(mark.x+.5);
      const distance=Math.abs(column-(a+b)/2)/((b-a)/2);
      const rise=Math.min((b-a)*.16,(f-t)*.35);
      const end=room.shape==='vault' ? t+rise*distance**2 : t;
      beam(ctx,column,end+3,f-4,true);
    }
    ctx.restore();
    // Dimension line for each part of the cutaway.
    if(t===y(top) || room.kind==='shaft') {
      ctx.strokeStyle='#92b1cb';ctx.lineWidth=1;
      ctx.beginPath();
      ctx.moveTo(a,12);ctx.lineTo(a,25);ctx.moveTo(b,12);ctx.lineTo(b,25);
      ctx.moveTo(a,19);ctx.lineTo(b,19);ctx.stroke();
      const caption=tr('shoreLength',{n:room.w});
      ctx.font='600 12px system-ui, sans-serif';ctx.textAlign='center';
      const box=Math.min(ctx.measureText(caption).width+14,step*room.w-4);
      ctx.fillStyle='#122940';ctx.fillRect((a+b-box)/2,9,box,19);
      ctx.fillStyle='#daeafb';ctx.fillText(caption,(a+b)/2,23);
    }
  }
}
