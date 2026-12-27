import { commissionedWork, workBonus } from '../sim/works.js';

const palette = {
  filterPlant: '#91d6db', insectFarm: '#ffc16e', workshop:'#ff9667',
  commons:'#f6c076', lab:'#b0dcff', hydroponics:'#b9db83',
};

// Hang the additions in the clear space just under the crown of the vault.
// They stay at the same world location when the camera is released or zooms.
export function drawCommission(ctx, box, sim, room) {
  const assignment = commissionedWork(sim,room);
  if (!assignment || room.state !== 'fitted') return;
  const ready = sim.tick >= assignment.readyTick;
  const working = workBonus(sim, room) > 0;
  const accent = working ? palette[room.roomType] : ready ? '#d8856c' : '#f5cc8c';
  const base = '#273235';
  const edge = '#2c251d';
  const radius = Math.max(4, Math.min(20, box.cell*.43));
  const midX = (box.left+box.right)*.5;
  ctx.save();
  ctx.translate(midX,box.top+.12*box.cell);
  ctx.strokeStyle = edge;
  ctx.lineWidth = Math.max(1,box.cell*.09);
  ctx.lineJoin = 'round';
  if (box.cell >= 11) {
    const span = box.width*.32;
    const pipe = box.cell*.67;
    const link = () => {
      ctx.beginPath();
      ctx.moveTo(-span,pipe+.27*box.cell);
      ctx.quadraticCurveTo(0,pipe-.40*box.cell,span,pipe+.27*box.cell);
      ctx.stroke();
    };
    link();
    ctx.strokeStyle = '#d1ac77';
    ctx.lineWidth = Math.max(.7,box.cell*.035);
    link();
    for(let i=-3;i<=3;i++){
      if (i===0) continue;
      const x = i*span/3;
      const y = pipe + box.cell*(-.065+.335*(i/3)**2);
      const h = Math.abs(i)%2 ? .18*box.cell : .32*box.cell;
      ctx.fillStyle = '#47372a';
      ctx.fillRect(x-1,y,2,h);
      if (working) {
        const a=ctx.createRadialGradient(x,y+h,0,x,y+h,radius);
        a.addColorStop(0,accent+'99'); a.addColorStop(1,accent+'00');
        ctx.fillStyle=a;
        ctx.fillRect(x-radius,y+h-radius,radius*2,radius*2);
      }
      ctx.fillStyle = working ? accent : '#716354';
      ctx.strokeStyle = '#463627';
      ctx.beginPath();
      ctx.arc(x,y+h,Math.max(1.6,box.cell*.085),0,Math.PI*2);
      ctx.fill(); ctx.stroke();
    }
  }
  ctx.scale(radius,radius);
  ctx.lineWidth=.11;
  ctx.strokeStyle = edge;
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.moveTo(-.8,-.4); ctx.lineTo(.8,-.4); ctx.lineTo(.8,1.53);
  ctx.lineTo(0,1.96); ctx.lineTo(-.8,1.53); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.strokeStyle=accent;
  ctx.lineWidth=.095;
  ctx.beginPath(); ctx.moveTo(-.64,-.25); ctx.lineTo(.64,-.25);
  ctx.lineTo(.64,1.4); ctx.lineTo(0,1.75); ctx.lineTo(-.64,1.4); ctx.closePath(); ctx.stroke();
  ctx.beginPath();
  if (working) {
    ctx.moveTo(-.44,.72); ctx.lineTo(0,.08); ctx.lineTo(.44,.72);
    ctx.lineTo(0,1.33); ctx.closePath();
    ctx.moveTo(-.2,.72); ctx.lineTo(.2,.72);
    ctx.moveTo(0,.51); ctx.lineTo(0,.93);
  } else if (ready) {
    ctx.moveTo(-.22,.25); ctx.lineTo(-.22,1.10);
    ctx.moveTo(.22,.25); ctx.lineTo(.22,1.10);
  } else {
    ctx.arc(0,.72,.44,0,Math.PI*2);
    ctx.moveTo(0,.37); ctx.lineTo(0,.72); ctx.lineTo(.28,.92);
  }
  ctx.stroke(); ctx.restore();
}
