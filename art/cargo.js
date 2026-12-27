import { P } from './palette.js';
import { box, ellipse, line, poly, gradient } from './primitives.js';

// The loaded shoulder and the nearer hand share the same local transform.
// Keep the lower grip at y=.32 in every variant so it travels with the gait.
function can(c, clean) {
  const edge = clean ? '#42676f' : '#796043';
  const face = clean ? '#86b9c4' : '#bc975d';
  const light = clean ? '#cce0d4' : '#ddc695';
  line(c,[-.09,0,-.09,-.18,.16,-.18,.2,.04],P.ink,.088);
  line(c,[-.09,0,-.09,-.18,.16,-.18,.2,.04],light,.038);
  box(c,-.25,-.145,.125,.11,edge,.015);
  box(c,-.27,-.165,.17,.06,light,.016);
  box(c,-.295,-.055,.565,.435,gradient(c,-.1,-.05,-.05,.48,face,edge),.067);
  line(c,[-.236,.05,-.22,.013,.195,.013],light,.021);
  box(c,-.235,.07,.07,.233,edge,.02,P.ink,.017);
  box(c,-.221,.129,.042,.149,light,.008,null);
  // A second cue independent of hue: the sediment line and suspended flecks.
  c.beginPath(); c.moveTo(.035,.035); c.bezierCurveTo(.247,.288,.093,.303,.035,.303);
  c.bezierCurveTo(-.109,.303,-.11,.196,.035,.035); c.closePath();
  c.fillStyle=clean?'#e4f0e2':'#65472e'; c.fill();
  if (!clean) {
    line(c,[-.047,.243,.027,.221,.112,.245],light,.024);
    ellipse(c,.044,.176,.019,.019,light);
  }
  line(c,[.217,.12,.217,.263],edge,.022);
}

function scraps(c) {
  // Sealed compost pail with a bail and a two-leaf stamp.
  poly(c,[-.29,-.014,.266,-.014,.219,.376,-.227,.376],gradient(c,-.28,0,.49,.05,'#b8b486','#617660'));
  line(c,[-.27,.05,-.18,.18,.11,.21,.23,.08],'#354847',.032);
  box(c,-.308,-.07,.59,.096,'#57705c',.022);
  line(c,[-.11,-.084,-.09,-.147,.082,-.147,.098,-.084],P.ink,.036);
  line(c,[-.246,-.036,.19,-.036],'#cec8a1',.018);
  ellipse(c,-.024,.209,.113,.11,'#3e5b4b');
  poly(c,[-.02,.25,-.01,.176,.063,.133,.037,.199],'#e8dda8',null);
  poly(c,[-.02,.25,-.085,.211,-.094,.165,-.035,.199],'#cacc91',null);
  ellipse(c,-.245,.071,.029,.029,'#d2bf92',P.ink,.014);
}

const mineral={
  coal:['#282e33','#657079'], stone:['#817c68','#c1b690'], clayRes:['#a35c47','#d19366'],
  sandRes:['#bd9b5b','#e2c998'], iron:['#784b39','#ba7953'], ironOre:['#784b39','#ba7953'],
};

function rubble(c,[fill,facet]) {
  for (const [x,y,r] of [[-.19,.077,.105],[.15,.011,.125],[-.046,-.013,.152],[.069,.102,.107]]) {
    c.save(); c.translate(x,y); c.scale(r,r);
    poly(c,[-1,.7,-.85,-.35,-.3,-1,.78,-.63,1,.62,0,1],fill,P.ink,.15);
    poly(c,[-.85,-.35,-.3,-1,.78,-.63,.19,-.26],facet,null);
    c.restore();
  }
  poly(c,[-.311,.088,.304,.088,.259,.372,-.266,.372],gradient(c,-.3,.09,.55,.03,'#a89071','#675749'));
  box(c,-.33,.047,.652,.079,'#806243',.01);
  line(c,[-.24,.181,.22,.181],'#c0a789',.022);
  for (const x of [-.202,.18]) line(c,[x,.07,x,.342],'#494744',.048);
}

function parcel(c, resource) {
  const medical=resource==='meds';
  const books=resource==='books';
  const color=medical?'#dad2b3':books?'#745e52':'#a67049';
  box(c,-.28,-.056,.55,.42,color,.057);
  box(c,-.304,-.094,.598,.103,color,.023);
  line(c,[-.222,-.06,.193,-.06],'#dfcf9e',.019);
  if (medical) {
    line(c,[-.006,.052,-.006,.27],P.red,.068);
    line(c,[-.11,.162,.098,.162],P.red,.068);
  } else {
    for(let i=0;i<3;i++) box(c,-.24,.045+.09*i,.452,.058,books?'#d8c697':'#684832',.012,null);
    for(const x of [-.142,.131]) line(c,[x,-.093,x,.35],'#d2b579',.047);
  }
}

export function drawCargo(c, resource) {
  if (resource==='waterClean'||resource==='waterDirty') can(c,resource==='waterClean');
  else if (resource==='organicWaste') scraps(c);
  else if (Object.hasOwn(mineral,resource)) rubble(c,mineral[resource]);
  else if (['food','meds','books'].includes(resource)) parcel(c,resource);
  else {
    box(c,-.30,-.12,.65,.52,gradient(c,-.3,-.1,.6,.5,'#bd9962','#8b673e'),.035);
    for(let i=0;i<3;i++) line(c,[-.28,-.01+i*.14,.32,-.01+i*.14], '#6b5137',.022);
    line(c,[-.18,-.10,-.18,.36], '#d3b378',.07);line(c,[.22,-.10,.22,.36], '#d3b378',.07);
    box(c,-.02,.09,.17,.10,'#d9ca9f',.012,null);
  }
}
