import { hash, clamp } from './palette.js';
import { line, poly, ellipse } from './primitives.js';

// A particular place above the shelter. The severed line and the old
// cooling towers are visible on both the cover and the playable section.
// All these marks are static, painted once into the landscape cache.
export function dustLight(ctx, x, y, radius, fading = 0, seed = 7) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(radius, radius);
  ctx.globalAlpha *= 1 - .76 * clamp(fading);
  const flare = ctx.createRadialGradient(0, 0, 0, 0, 0, 5.6);
  flare.addColorStop(0, '#ffdeb0f5');
  flare.addColorStop(.21, '#ffb765a5');
  flare.addColorStop(.46, '#e5734338');
  flare.addColorStop(1, '#bf4f3100');
  ctx.save(); ctx.scale(1.42, 1);
  ellipse(ctx, 0, 0, 5.6, 5.6, flare);
  ctx.restore();
  const disk = ctx.createLinearGradient(0, -1, 0, 1);
  disk.addColorStop(0, '#ffefc6'); disk.addColorStop(.5, '#ffdf9c'); disk.addColorStop(1, '#ffb968');
  ellipse(ctx, 0, 0, 1, 1, disk);
  // Ribbons of smoke curl in front of the sun. The lower edge catches light.
  for (let i = 0; i < 32; i++) {
    const dx = (hash(seed, i + 50) - .5) * 11;
    const dy = (hash(seed, i + 80) - .49) * 4.7;
    const span = .3 + hash(seed, i + 120) * 2.5;
    const h = .016 + hash(seed, i + 160) ** 2 * .12;
    const alpha = .08 + hash(seed, i + 170) * .19;
    ctx.fillStyle = `rgba(99,64,61,${alpha})`;
    ctx.beginPath(); ctx.moveTo(dx - span, dy);
    for (let k = -10; k <= 10; k++) {
      const t = k / 10;
      ctx.lineTo(dx + t * span, dy - h * (1 - t * t) * (.35 + hash(3 * i + seed, k + 90)));
    }
    ctx.lineTo(dx + span * .24, dy + h * .38);
    ctx.closePath(); ctx.fill();
    line(ctx, [dx - span * .3, dy + h * .26, dx + span * .55, dy + h * .23], '#ffdda729', .012);
  }
  ctx.restore();
}

function tower(ctx, x, y, height, ink) {
  ctx.save(); ctx.translate(x, y); ctx.scale(height / 100, height / 100);
  ctx.beginPath(); ctx.moveTo(-36, 0);
  ctx.bezierCurveTo(-20, -32, -13, -60, -21, -98);
  ctx.lineTo(22, -98); ctx.bezierCurveTo(13, -65, 20, -29, 36, 0);
  ctx.closePath(); ctx.fillStyle = ink; ctx.fill();
  ellipse(ctx, 0, -98, 21, 2, ink);
  line(ctx, [-21, -96, 21, -96], '#ffc57947', 1.4);
  line(ctx, [20, -97, 17.8, -75, 18.4, -58, 22, -40, 30, -15], '#ffbf8044', 1.8);
  for (let k = -2; k <= 2; k++) line(ctx, [7*k,-94, 6*k,-70, 7*k,-47, 10*k,-24, 14*k,0], '#17262e25', 1);
  ctx.restore();
}

export function distantPlant(ctx, x, y, height, recovery = 0) {
  ctx.save(); ctx.translate(x, y); ctx.scale(height / 100, height / 100);
  const ink = recovery > .5 ? '#556572' : '#705951';
  ctx.globalAlpha *= .72 - .35 * recovery;
  tower(ctx, -55, 0, 73, ink);
  tower(ctx, -14, 0, 90, ink);
  for (let i = 0; i < 3; i++) {
    const left = 57 + i * 19;
    const top = [-129, -109, -82][i];
    poly(ctx, [left,0, left+3,top, left+9,top, left+13,0], ink, null);
    line(ctx, [left+2,top+3,left+10,top+3], '#312e3177', 2);
    for (let j = 0; j < 3; j++) line(ctx, [left+2,top+10+j*10,left+10,top+10+j*10], '#f3aa7255', 4);
  }
  poly(ctx, [1,0,1,-18,28,-19,28,-34,59,-34,59,-26,79,-34,79,-26,99,-34,99,-23,106,-19,106,0], ink, null);
  ctx.restore();
}

function lattice(ctx, x, y, height, angle, ink) {
  ctx.save(); ctx.translate(x,y); ctx.rotate(angle); ctx.scale(height/180, height/180);
  for (const sign of [-1, 1]) {
    const a = sign;
    line(ctx, [a*30,0,a*10,-102,a*7,-165,0,-184], ink, 2.9);
    line(ctx, [a*25,0,a*9,-71,a*10,-102], ink, 1.5);
    for (let j = 0; j < 4; j++) {
      const z = -j*25;
      line(ctx, [a*(30-j*5),z, -a*(25-j*5),z-25, a*(25-j*5),z-25], ink, 1.3);
    }
    for (let j = 0; j < 3; j++) {
      const z = -109-j*24;
      const w = 39-j*7;
      line(ctx, [a*9,z-15,a*w,z,-a*w,z,-a*9,z-15,a*9,z], ink, 2);
      line(ctx, [a*w,z,a*w,z+8], ink, 1.5);
      for (let k = 0; k < 3; k++) line(ctx,[a*w-2,z+2+k*2,a*w+2,z+2+k*2],ink,1);
    }
  }
  ctx.restore();
}

export function brokenLine(ctx, x, y, height, strength = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(height / 180, height / 180);
  ctx.globalAlpha *= strength;
  const ink = '#202429';
  const far = '#35383b';
  lattice(ctx, -353, 0, 110, -.13, far);
  lattice(ctx, 0, 0, 180, .055, ink);
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const startX = -33 + i*8;
    const startY = -103-i*24;
    ctx.beginPath(); ctx.moveTo(startX, startY);
    ctx.quadraticCurveTo(-173, -10 + i * 4, -342 + (i*3), -63 - i*15);
    ctx.lineWidth = i === 1 ? 1.5 : .96; ctx.strokeStyle = far; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(44 - i*5, startY + 3);
    if (i < 2) ctx.quadraticCurveTo(132, -20 + i * 8, 320, -71 - i * 21);
    else ctx.bezierCurveTo(72,-105,59,-93,86,-66);
    ctx.strokeStyle = ink; ctx.stroke();
  }
  ctx.restore();
}
