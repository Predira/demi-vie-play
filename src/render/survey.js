import { aquiferContact, currentWaterTableDepth } from '../sim/groundwater.js';
import { plannedAquiferCuts } from '../sim/waterChain.js';

// The lens is a survey, not an X-ray. The player's plans remove both clay
// shielding and well contacts before a miner actually reaches them.
export function surveyCells(sim, view) {
  const { world } = sim;
  const { left, top, width, height, cellSize } = view;
  const depth = currentWaterTableDepth(sim);
  const cuts = plannedAquiferCuts(sim);
  const isContact = (x, y) => world.inBounds(x, y) && world.isVisible(x, y)
    && !cuts.has(world.index(x, y)) && aquiferContact(world, x, y, depth);
  const cells = [];
  const endY = Math.min(world.height, Math.ceil(top + height / cellSize));
  const endX = Math.min(world.width, Math.ceil(left + width / cellSize));
  for (let y = Math.max(0, Math.floor(top)); y < endY; y++) {
    for (let x = Math.max(0, Math.floor(left)); x < endX; x++) {
      if (!isContact(x, y)) continue;
      cells.push({ x, y, north: !isContact(x,y-1), west: !isContact(x-1,y),
        south: !isContact(x,y+1), east: !isContact(x+1,y) });
    }
  }
  return cells;
}

export function drawSurvey(ctx, game, view) {
  if (!game.showAquifers) return;
  const cells = surveyCells(game.sim, view);
  if (!cells.length) return;
  ctx.save();
  const c = view.cellSize;
  const edge = new Path2D();
  const hatching = new Path2D();
  ctx.beginPath();
  for (const cell of cells) {
    const x = view.sx(cell.x);
    const y = view.sy(cell.y);
    ctx.rect(x, y, c, c);
    hatching.moveTo(x, y + c);
    hatching.lineTo(x + c, y);
    if (c >= 20) {
      hatching.moveTo(x, y + c / 2);
      hatching.lineTo(x + c / 2, y);
      hatching.moveTo(x + c / 2, y + c);
      hatching.lineTo(x + c, y + c / 2);
    }
    if (cell.north) { edge.moveTo(x, y); edge.lineTo(x + c, y); }
    if (cell.south) { edge.moveTo(x, y + c); edge.lineTo(x + c, y + c); }
    if (cell.west) { edge.moveTo(x, y); edge.lineTo(x, y + c); }
    if (cell.east) { edge.moveTo(x + c, y); edge.lineTo(x + c, y + c); }
  }
  ctx.fillStyle = 'rgba(24,153,191,.30)';
  ctx.fill();
  ctx.lineWidth = Math.max(.85, c * .045);
  ctx.strokeStyle = 'rgba(154,237,255,.62)';
  ctx.stroke(hatching);
  ctx.lineWidth = 1.65;
  ctx.strokeStyle = '#9aedff';
  ctx.stroke(edge);
  ctx.restore();
}
