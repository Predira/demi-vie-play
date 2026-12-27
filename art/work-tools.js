import { P } from './palette.js';
import { box, ellipse, line, poly } from './primitives.js';
import { drawCargo } from './cargo.js';

// The far hand supports the object. The near hand moves independently,
// reaching the tool in torso coordinates. Hip, head and feet stay available
// to the same light, breath, picking and footstep models as ordinary work.
export function workHands(s, tool, t) {
  const turn = Math.sin(t * 2.45), lift = Math.cos(t * 2.45);
  const a = [.47, -.16 + .013 * lift];
  if (tool === 'load') {
    const rise = .5 - .5 * Math.cos(t * 2.7);
    s.hands = [[.53 - .14 * rise, .015 - .25 * rise], [.34 - .14 * rise, .035 - .25 * rise]];
  } else if (tool === 'tray' || tool === 'shoots') {
    s.hands = [a, [a[0]-.05+.13*turn, a[1]-.245-.045*lift]];
  } else if (tool === 'meal') {
    s.hands = [a, [a[0]+.095*turn, a[1]-.31+.036*lift]];
  } else if (tool === 'sample' || tool === 'care') {
    s.hands = [a, [a[0]-.043+.025*turn, a[1]-.24-.071*lift]];
  } else if (tool === 'notes') {
    s.hands = [a, [a[0]-.09+.042*Math.sin(t*7), a[1]-.127+.055*turn]];
  } else return false;
  return true;
}

function tray(c, shoots) {
  box(c,-.245,-.145,.5,.122,'#916648',.024);
  box(c,-.27,-.157,.55,.055,'#dbad65',.015);
  line(c,[-.18,-.062,.17,-.062],'#d2ad80',.018);
  for (let i=0; i<3; i++) {
    const x = (i-1)*.153, y = -.157;
    if (shoots) {
      line(c,[x,y,x+.016,y-.12],'#bbca84',.022);
      poly(c,[x+.01,y-.055,x-.078,y-.127,x-.042,y-.061],'#8db078','#303d30',.013);
      poly(c,[x+.013,y-.09,x+.085,y-.163,x+.072,y-.102],'#bfc87a','#303d30',.013);
    } else {
      line(c,[x-.039,y-.025,x-.055,y-.067,x-.068,y-.05],'#eed4ac',.014);
      ellipse(c,x,y-.035,.052,.025,'#ac6638',P.ink,.015);
      line(c,[x+.007,y-.057,x-.002,y-.014],'#f4cc77',.016);
      ellipse(c,x-.04,y-.045,.017,.02,'#4e3324');
    }
  }
}

function pot(c) {
  line(c,[-.14,-.095,-.30,-.045],P.ink,.073);
  line(c,[-.14,-.095,-.30,-.045],'#b78d5a',.038);
  box(c,-.189,-.144,.38,.16,'#7b8985',.045);
  ellipse(c,0,-.139,.199,.055,'#cf9853',P.ink,.02);
  ellipse(c,-.083,-.145,.053,.015,'#f1c474');
  line(c,[.11,-.073,.1,-.03],'#dbd3b3',.026);
}

function sample(c, care) {
  box(c,-.087,-.18,.174,.196,care?'#dfd5ba':'#cfe0d8',.036);
  box(c,-.055,-.25,.11,.08,'#aec3c1',.016);
  if (care) {
    line(c,[-.043,-.083,.043,-.083],'#a95242',.035);
    line(c,[0,-.128,0,-.038],'#a95242',.035);
  } else {
    box(c,-.073,-.123,.146,.114,'#478795',.022,null);
    line(c,[-.037,-.115,-.037,-.066],'#ddf8e6',.018);
  }
}

function notes(c) {
  box(c,-.119,-.314,.262,.326,'#875937',.022);
  box(c,-.092,-.286,.202,.253,'#efdeb1',.008,null);
  box(c,-.048,-.337,.115,.065,'#819492',.014);
  for(let i=0;i<4;i++) line(c,[-.067,-.235+i*.043,.062-i*.013,-.235+i*.043],'#795a40',.013);
}

export function drawWorkTool(c, s, tool, cargo) {
  const [a,h] = s.hands;
  c.save();
  c.translate(...a); c.rotate(-s.lean);
  if (tool==='load') {
    c.scale(.78,.78); c.translate(.105,-.335);
    drawCargo(c,cargo);
  } else if (tool==='tray' || tool==='shoots') tray(c,tool==='shoots');
  else if (tool==='meal') pot(c);
  else if (tool==='sample' || tool==='care') sample(c, tool==='care');
  else if (tool==='notes') notes(c);
  c.restore();
  if (tool==='load') return;
  if (tool==='tray' || tool==='shoots') {
    line(c,[h[0]-.045,h[1]-.102,h[0]+.032,h[1]+.09],P.ink,.039);
    line(c,[h[0]-.045,h[1]-.102,h[0]+.032,h[1]+.09],'#d2b178',.019);
    ellipse(c,h[0]+.04,h[1]+.104,.035,.032,'#e1ddc2',P.ink,.013);
  } else if (tool==='meal') {
    line(c,[h[0]+.027,h[1]-.14,h[0]-.008,h[1]+.149],P.ink,.048);
    line(c,[h[0]+.027,h[1]-.14,h[0]-.008,h[1]+.149],'#e9c28d',.026);
    ellipse(c,h[0]-.009,h[1]+.15,.048,.03,'#e4b46e',P.ink,.019);
  } else if (tool==='notes') {
    line(c,[h[0]-.082,h[1]-.05,h[0]+.089,h[1]+.016],P.ink,.04);
    line(c,[h[0]-.082,h[1]-.05,h[0]+.072,h[1]+.012],'#efb754',.02);
  } else {
    box(c,h[0]-.043,h[1]-.044,.111,.066,tool==='care'?'#ad5949':'#677d7a',.013);
  }
}
