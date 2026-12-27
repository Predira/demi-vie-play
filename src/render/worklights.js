import { samplePose, colonistFeatures } from '../../art/colonist.js';
import { headSubmerged } from '../sim/immersion.js';

// Start from the exact boot placement painted by drawColonists, including
// movement interpolation and changes of gait. Mirror the helmet lens through
// the same face, shoulder and hip transforms as the articulated sprite.
export function lampAnchor(placement) {
  const {options,cellScale,x,y}=placement;
  const {age,pose,seed,t,sex}=options;
  const s=samplePose(pose,t,age);
  const width=colonistFeatures(seed,age,sex).width;
  const head=s.head+(age==='elder' ? .055 : 0);
  const a=age==='child'?1.08:1,b=age==='child'?1.06:1;
  const dx=width*((age==='elder' ? .055 : .015)+.19*a*Math.cos(head)+.29*b*Math.sin(head));
  const dy=(age==='elder' ? -.69 : -.72)+.19*a*Math.sin(head)-.29*b*Math.cos(head);
  const facing=options.facing===-1?-1:1;
  const scale=s.scale*cellScale;
  return {
    x:x+facing*scale*(s.hip[0]+dx*Math.cos(s.lean)-dy*Math.sin(s.lean)),
    y:y+scale*(s.hip[1]+dx*Math.sin(s.lean)+dy*Math.cos(s.lean)),
    angle:Math.max(-.35,Math.min(.7,.19+s.lean*.55+head)), facing,
  };
}

// Adjacent galleries at the same elevation are one open passage, even
// when drawn as separate orders. Neither a wall nor a closed door passes light.
export function lightReach(sim,room,from) {
  const regions=[room];
  let left=room.x, right=room.x+room.w;
  if(room.kind==='gallery') {
    const nextTo=edge=>sim.excavations.find(r=>r.kind==='gallery' && r.state==='dug'
      && r.y===room.y && r.h===room.h && r.w>0 && edge(r));
    while(left>from-4) {
      const r=nextTo(r=>r.x+r.w===left);
      if(!r)break;
      left=r.x;regions.push(r);
    }
    while(right<from+4) {
      const r=nextTo(r=>r.x===right);
      if(!r)break;
      right+=r.w;regions.push(r);
    }
    for(const door of sim.doors??[]) {
      const x=door.x+.5;
      if(door.open || door.y+2<=room.y || door.y>=room.y+room.h || x<left || x>right)continue;
      if(x<from)left=x;
      else right=x;
    }
  }
  return {regions,left,right};
}

export function passageLights(sim,view,entries) {
  if(!entries?.length || !sim.world?.cellExcavation)return [];
  const lights=[];
  const {world}=sim;
  for(const {colonist,placement} of entries){
    const {x,y,options}=placement;
    if(colonist.health<=0 || placement.machine || options.pose==='sleep' || options.action || options.age==='child')continue;
    const px=Math.floor(x),py=Math.floor(y-.45);
    if(!world.inBounds(px,py) || !world.isVisible(px,py))continue;
    const id=world.cellExcavation[world.index(px,py)];
    if(id<0)continue;
    const room=sim.excavation(id);
    if (!room || room.state!=='dug' || room.initial ||
        (room.kind!=='gallery' && room.kind!=='shaft' && room.kind!=='room' && room.kind!=='quarry'))continue;
    if(world.water && headSubmerged(sim,px,py)) continue;
    const lamp=lampAnchor(placement);
    lights.push({...lamp,x:view.sx(lamp.x),y:view.sy(lamp.y),room,...lightReach(sim,room,x),
      beam:room.kind!=='shaft'&&options.pose!=='climb',size:view.cellSize});
  }
  return lights;
}

// Cut a moving pool from the existing darkness. Its extent never crosses
// the excavated boundary. The rock itself remains unlit and undiscovered.
export function cutLamp(mask,light) {
  const {x,y,size:c,facing,angle,beam}=light;
  const reach=c*(beam?2.45:1.75);
  const u=x+(beam ? .5*c*facing : 0),v=y+.4*c;
  const g=mask.createRadialGradient(u,v,0,u,v,reach);
  g.addColorStop(0,'rgba(0,0,0,.97)');
  g.addColorStop(.38,'rgba(0,0,0,.85)');
  g.addColorStop(1,'rgba(0,0,0,0)');
  mask.fillStyle=g;mask.fillRect(u-reach,v-reach,reach*2,reach*2);
  if(!beam)return;
  mask.translate(x,y);mask.scale(c*facing,c);mask.rotate(angle);
  const ray=mask.createRadialGradient(1.95,0,0,1.95,0,2.1);
  ray.addColorStop(0,'rgba(0,0,0,.9)');ray.addColorStop(1,'rgba(0,0,0,0)');
  mask.scale(1,.5);mask.fillStyle=ray;mask.fillRect(0,-2.1,4.1,4.2);
}

export function paintLamp(ctx,light) {
  const {x,y,size:c,facing,angle,beam}=light;
  ctx.translate(x,y);ctx.scale(c*facing,c);ctx.rotate(angle);
  const aura=ctx.createRadialGradient(0,0,.01,0,0,.46);
  aura.addColorStop(0,'#ffecabbe');aura.addColorStop(.3,'#ffca691d');aura.addColorStop(1,'#ffbf6500');
  ctx.fillStyle=aura;ctx.fillRect(-.46,-.46,.92,.92);
  if(beam){
    const shade=ctx.createLinearGradient(0,0,3.8,0);
    shade.addColorStop(0,'#ffdf8a48');shade.addColorStop(.45,'#ffd37b24');shade.addColorStop(1,'#ffda8100');
    ctx.fillStyle=shade;ctx.beginPath();
    ctx.moveTo(0,-.04);ctx.lineTo(3.8,-1.15);ctx.lineTo(3.8,1.15);ctx.lineTo(0,.04);ctx.closePath();ctx.fill();
  }
  ctx.fillStyle='#252723';ctx.fillRect(-.1,-.076,.155,.145);
  ctx.fillStyle='#fff1ab';ctx.beginPath();ctx.arc(.03,0,.056,0,2*Math.PI);ctx.fill();
}
