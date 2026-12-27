import { infirmaryLayout } from '../../art/props-domestic.js';

// Care progress belongs to the sim. These anchors only stage the cutaway.
// Several people share the door cell in the simulation. Use one patient per
// real cot and two seats near the ends, keeping the working clinician visible.
// The roster includes the whole group. Selection can always bring someone
// into the foreground without moving another person's job or path.
function reachesBed(sim,room,person) {
  const w = sim.world;
  const x = Math.round(person.x), y = Math.round(person.y);
  if (!w?.cellExcavation || y !== room.y+room.h-1 || w.cellExcavation[w.index(x,y)]!==room.id) return false;
  for(let px=room.x;px<room.x+room.w;px++) {
    const cell = w.index(px,y);
    if(w.cellExcavation[cell]!==room.id || !w.isVisible(px,y) || !w.isEmpty(px,y) || w.isEmpty(px,y+1)
      || w.water[cell] || w.water[w.index(px,y-1)]) return false;
  }
  return true;
}

export function carePlaces(sim, focus=null) {
  const result = new Map(), groups=new Map();
  for(const person of sim.colonists) {
    if (person.health<=0 || person.dead || person.suit || person.carrying ||
        person.task!=='caring' || person.personal?.type!=='care') continue;
    const id = person.personal.excavationId;
    const room=sim.excavation?.(id);
    if (!room || room.roomType!=='infirmary' || room.state!=='fitted' || room.w<5 ||
        !reachesBed(sim,room,person)) continue;
    if(!groups.has(room)) groups.set(room,[]);
    groups.get(room).push(person);
  }
  for(const [room,patients] of groups) {
    const {floor,bw,beds}=infirmaryLayout(room.w,room.h);
    const places=beds.map(left=>({
      x:room.x+left+bw/2-.06, y:room.y+floor-.79, facing:1, pose:'sleep', scale:.9,
    }));
    // The ends of a round bay curve up. Hinge the seats to the wall
    // above the curve, with the feet resting on the folding footboards.
    const inset=room.shape==='round' ? 1.03 : .89;
    const floorY=room.y+floor-(room.shape==='round' ? .19 : .01);
    const seats = [
      {x:room.x+inset,y:floorY,facing:1},
      {x:room.x+room.w-inset,y:floorY,facing:-1},
    ];
    // Leave one aisle for a clinician actively treating the patients.
    const job=sim.jobs?.find(j=>j.type==='produce' && j.excavationId===room.id && j.status==='active');
    const medic=job && sim.colonists.find(p=>p.id===job.colonistId && p.health>0 && p.task==='working' && !p.suit);
    if(medic && reachesBed(sim,room,medic)) {
      const [spot]=seats.splice(medic.x<room.x+room.w/2?0:1,1);
      result.set(medic.id,{...spot,pose:'work',scale:.91});
    }
    for(const seat of seats) places.push({...seat,pose:'sit',scale:.83,chair:true});
    patients.sort((a,b)=>a.id-b.id);
    const chosen=patients.findIndex(p=>p.id===focus);
    if (chosen>=places.length) {
      const last=places.length-1;
      [patients[last],patients[chosen]]=[patients[chosen],patients[last]];
    }
    for (const [i,person] of patients.entries()) {
      result.set(person.id,places[i] ?? {behind:true});
    }
  }
  return result;
}

export function drawClinicChair(ctx, x, y, size, facing) {
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(size*facing,size);
  ctx.strokeStyle='#282928';ctx.lineWidth=.065;
  ctx.beginPath();
  ctx.moveTo(-.36,-1.02);ctx.lineTo(-.36,-.43);
  ctx.lineTo(-.12,.01);ctx.lineTo(.6,.01);
  ctx.moveTo(-.12,.01);ctx.lineTo(.14,-.46);
  ctx.stroke();
  ctx.fillStyle='#99826c';ctx.fillRect(-.15,-.005,.77,.045);
  ctx.fillStyle='#775136';ctx.fillRect(-.46,-.49,.72,.10);
  ctx.fillStyle='#d5a375';ctx.fillRect(-.45,-.495,.68,.036);
  ctx.fillStyle='#8c6549';ctx.fillRect(-.46,-1.08,.12,.43);
  ctx.restore();
}
