// Architectural plates on a 360 × 114 grid. One set of drawing tools for
// all six rooms, so the finished work and its paper plan share a seal.
const cream = '#ffe5ae', ink = '#142732', blue = '#92d5db', amber = '#e2a563';
const fine = '#658e99', dull = '#355360', green = '#abc794';

function pens(c) {
  const shape = (path, stroke = cream, width = 1.3, fill = null) => {
    if (fill) { c.fillStyle = fill; c.fill(path); }
    c.strokeStyle = stroke; c.lineWidth = width; c.stroke(path);
  };
  const path = (d, ...args) => shape(new Path2D(d), ...args);
  const circle = (x, y, r, ...args) => {
    const p = new Path2D();
    p.arc(x, y, r, 0, Math.PI * 2);
    shape(p, ...args);
  };
  const rect = (x, y, w, h, line = cream, fill = ink, radius = 0, width = 1) => {
    const p = new Path2D();
    if (radius) p.roundRect(x, y, w, h, radius);
    else p.rect(x, y, w, h);
    shape(p, line, width, fill);
  };
  return { path, rect, circle };
}

function tank(c, p, x, y, h, level) {
  c.save();
  c.translate(x, y);
  p.path('M-16 0 H16 M-10 0 V-12 M10 0 V-12', fine, 2.5);
  p.rect(-17, -h, 34, h-6, cream, ink, 7, 1.5);
  p.rect(-14, -level-9, 28, level, blue, '#2d5969', 3, 1);
  p.path('M-13 -15 H9 M-13 -19 H-5 M-12 -23 H4', blue, .8);
  for (let k=14; k<h-3; k+=6) p.path('M18 -'+k+' h4', fine, 1);
  p.path('M-19 -11 H19 M-19 -14 H19', cream, 1.1);
  p.circle(3, -23, 2, cream, .9);
  p.circle(-4, -28, 1, blue, .8);
  c.restore();
}

function wheel(c, p, x, y, r) {
  c.save(); c.translate(x,y);
  p.circle(0,0,r,amber,2.2,ink);
  p.circle(0,0,r-3,cream,.8);
  for (let i=0;i<8;i++) {
    p.path('M0 0 V'+(r-3),amber,1);
    c.rotate(Math.PI/4);
  }
  p.circle(0,0,3,cream,1,ink);
  c.restore();
}

const drawings = {
  filterPlant(c, p) {
    p.path('M52 79 H83 V49 Q83 43 90 43 H144 V25 H204 V45 H253 V84 H285',blue,3);
    p.path('M83 47 H146 M150 29 H200 M207 49 H249',fine);
    for (const [x,h,f] of [[105,46,22],[153,64,37],[201,64,34],[249,46,21]]) tank(c,p,x,94,h,f);
    p.path('M177 83 V47 M158 80 H196',amber,2);
    wheel(c,p,177,56,8);
    p.circle(177,38,6,cream,1,ink);
    p.path('M177 38 l2 -3',cream);
  },
  insectFarm(c,p) {
    for(let i=0;i<3;i++) {
      const x=100+i*54;
      p.rect(x,41,46,51,cream);
      for(let k=0;k<4;k++){
        const y=45+k*11;
        p.rect(x+3,y,40,8,amber,'#4d3924',0,.8);
        p.path('M'+(x+20)+' '+(y+3)+' h6',cream,2);
        for(let j=0;j<4;j++) p.circle(x+7+j*3,y+4,.85,amber,.6);
      }
    }
    p.path('M96 40 H260 M106 36 H250 M128 32 V24 H229 V33 M92 94 V62 H83 V94 M267 94 V65 H276 V94',blue);
    for(let x=129;x<241;x+=12) p.path('M'+x+' 32 l4 -5 h5 l3 5 -3 5 h-5 Z',amber,1);
    p.circle(179,31,9,amber,1,ink);
    p.path('M172 32 C167 23 177 25 179 31 C181 25 191 23 186 32 M175 32 h8 M176 35 h6',cream);
  },
  commons(c,p) {
    p.path('M83 94 V65 H273 V94 M94 95 V70 H264 V95',fine,1.8);
    p.rect(81,63,196,5,cream,'#725334');
    for(let x=103;x<268;x+=31){
      p.rect(x,77,18,4,amber,'#50412e');
      p.path('M'+(x+2)+' 81 v12 m14 0 v-12',cream);
      p.path('M'+x+' 57 h20 l-4 5 h-12 Z',blue);
      p.circle(x+10,54,1.5,amber,1);
    }
    for(const x of [126,178,230]){
      p.path('M'+x+' 21 V37 m-6 7 l6 -8 6 8 Z',cream,1.4);
      p.circle(x,45,2,cream,1,amber);
      p.path('M'+(x-10)+' 42 l-5 2 m5 3 l-5 4 m25 -9 l5 2 m-5 3 l5 4',amber);
    }
  },
  workshop(c,p) {
    p.path('M83 94 V63 H148 V94 M92 94 V67 H142 V94 M112 63 V40 H130 L145 51 H126 V65',cream,2);
    p.path('M122 44 h16 l12 6 h-30 V31 H217 V63 M180 31 V81',blue,2);
    wheel(c,p,213,64,24);
    wheel(c,p,250,77,14);
    p.path('M155 94 V81 H192 V94 M147 71 H179 L167 80 H159 L155 76 Z',amber,2);
    for (let i=0;i<6;i++) p.path('M'+(99+i*6)+' 74 v15',fine);
    p.path('M104 60 Q94 53 99 46 M171 64 l3 -7 M177 68 l8 -3 M162 64 l-4 -5',amber,1.6);
  },
  hydroponics(c,p) {
    p.path('M75 91 H288 V72 H277 M80 89 V57 H136 V38 H211 V57 H262',blue,2.6);
    for(let i=0;i<3;i++){
      const n=[9,7,5][i], y=80-19*i, x=179-n*10;
      p.rect(x,y,20*n,8,blue,'#2d5363');
      for(let j=0;j<n;j++){
        c.save(); c.translate(x+j*20+10,y-1);
        p.path('M0 1 Q-7 0 -7 -8 Q0 -5 0 1 M0 1 Q7 0 7 -10 Q0 -6 0 1 V7',green,1.3);
        c.restore();
      }
    }
    p.path('M108 94 V70 M249 94 V70 M135 94 V43 M225 94 V43 M145 24 H218',cream,1.5);
  },
  lab(c,p) {
    p.rect(87,68,186,6,cream,'#384a49');
    p.path('M91 94 V75 H267 V94 M98 94 V78 H260 V94 M143 74 V94 M226 74 V94',cream,1.5);
    p.path('M158 65 H197 Q211 59 205 44 Q201 37 189 38 V44 Q202 41 201 54 Q201 59 192 61 H159 Z',blue,2);
    p.path('M161 57 H189 M177 45 L165 29 L174 23 L188 40 Z M162 29 L174 20 M179 45 l2 4 6 -4 -3 -5',cream,2);
    p.circle(191,40,5,amber,2,ink);
    for(const x of [109,132,237,251]){
      c.save();c.translate(x,67);
      p.path('M-3 -18 V-12 L-8 -3 Q-9 0 -6 0 H6 Q9 0 8 -3 L3 -12 V-18 M-5 -18 H5',cream,1.1);
      p.path('M-5 -6 H5 L7 -2 H-7 Z',x<150?amber:blue,1.1);
      c.restore();
    }
  },
};

export function drawWorkPlan(canvas, type) {
  if (!canvas.getContext || typeof Path2D !== 'function') return;
  const c = canvas.getContext('2d');
  if (!c || !Object.hasOwn(drawings, type)) return;
  c.save();
  c.scale(canvas.width/360, canvas.height/114);
  c.fillStyle=ink; c.fillRect(0,0,360,114);
  const p=pens(c);
  c.lineJoin='round'; c.lineCap='round';
  for(let x=0;x<360;x+=10) p.path('M'+x+' 0 V114',dull,.38);
  for(let y=4;y<114;y+=10) p.path('M0 '+y+' H360',dull,.38);
  p.path('M52 94 V64 C52 -6 308 -6 308 64 V94 M57 94 V64 C57 1 303 1 303 64 V94',fine,1.6);
  p.path('M47 95 H313 M47 98 H313',blue,1);
  p.path('M52 101 V110 M308 101 V110 M52 106 H308 M50 108 l5 -5 M305 108 l5 -5 M39 12 V95 M34 12 H44 M34 95 H44',fine,1);
  for(let x=54;x<301;x+=8) p.path('M'+x+' 99 l4 -4',fine,.8);
  for(let i=0;i<=12;i++) p.path('M'+(60+20*i)+' 106 v'+(i%3===0?4:2),cream,.65);
  p.path('M8 11 h10 M13 6 v10 M341 11 h10 M346 6 v10 M8 102 h10 M13 97 v10 M341 102 h10 M346 97 v10',blue,.8);
  drawings[type](c,p);
  c.restore();
}
