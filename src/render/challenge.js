import { drawColonist } from '../../art/colonist.js';

// Miniatures for the playable starts. Coordinates are in the same
// 268 × 116 illustration, independent of screen resolution or UI scale.
export function drawChallenge(canvas,id) {
  const c=canvas.getContext('2d');
  c.save();
  c.scale(canvas.width/268,canvas.height/116);
  const box=(x,y,w,h,color)=>{ c.fillStyle=color;c.fillRect(x,y,w,h); };
  const path=(color,...points)=>{
    c.beginPath();c.moveTo(...points[0]);points.slice(1).forEach(p=>c.lineTo(...p));c.closePath();
    c.fillStyle=color;c.fill();
  };
  const line=(color,w,...xy)=>{
    c.beginPath();c.moveTo(xy[0],xy[1]);
    for(let i=2;i<xy.length;i+=2)c.lineTo(xy[i],xy[i+1]);
    c.lineWidth=w;c.strokeStyle=color;c.stroke();
  };
  const disk=(x,y,r,color)=>{c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();};
  const glow=(x,y,r,color)=>{
    const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'transparent');
    box(x-r,y-r,r*2,r*2,g);
  };
  const grad=(bottom,top)=>{
    const g=c.createLinearGradient(0,116,0,0);g.addColorStop(0,bottom);g.addColorStop(1,top);return g;
  };
  const person=(x,y,px,seed,pose,job,tool,facing=1)=>drawColonist(c,x,y,px,
    {seed,pose,job,tool,t:.79,facing,cargo:'food',age:'adult'});
  if(id==='plafond') {
    box(0,0,268,116,grad('#172634','#394652'));
    for (let k=0;k<14;k++) line('#121f2788',1.8,0,k*11,93,k*10-5,222,k*9.5+3,268,k*10+1);
    for(const x of [19,144]) {
      c.beginPath();c.moveTo(x,96);c.lineTo(x,60);c.bezierCurveTo(x+2,18,x+101,18,x+104,60);
      c.lineTo(x+104,96);c.closePath();c.fillStyle=grad('#614f3f','#302d29');c.fill();
      c.lineWidth=3.5;c.strokeStyle='#c9a778';c.stroke();
      for(let j=0;j<4;j++)line('#b9a17755',1,x+1,60+j*9,x+103,60+j*9);
      line('#202523',1,x+52,30,x+52,48);
      glow(x+52,47,45,'#ffd174b0');disk(x+52,47,4,'#ffeaa6');
      const p=x===19?x+89:x+15;
      line('#241c19',7,p,94,p,49);
      line('#d8ad67',4,p,94,p,49,p+(x===19?-14:14),37);
      line('#e4bd7b',4,p-10,46,p+10,46);
    }
    box(122,0,23,116,'#111f27');
    for(let i=0;i<15;i++)line('#b6a182',2,127,3+8*i,140,3+8*i);
    for(const x of [126,140]) box(x,0,2.4,116,'#977d59');
    line('#f4cb82',1.2,20,107,20,102,248,102,248,107);
    person(70,95,21,6,'work','tech');person(190,95,22,12,'walk','hauler',null,-1);
  } else if(id==='recolte') {
    box(0,0,268,116,grad('#827752','#192f31'));
    for(let i=0;i<10;i++) box(22+i*26,0,1.3,112,'#111c2980');
    for (const x of [26,107]) {
      box(x-6,19,83,86,'#13282b');box(x-3,22,77,79,'#3f5143');
      for (let i=0;i<3;i++) {
        const y=43+24*i;
        box(x,y-18,70,2,'#d7c68b');glow(x+34,y-12,31,'#b1ce7b77');
        for(let j=0;j<6;j++){
          const a=x+6+11*j;
          if(x===26){
            line('#fce0a7',1,a,y-3,a-2,y-9,a-5,y-10);
            disk(a,y-4,2.7,'#e1ae62');disk(a-3,y-5,1.3,'#201e1a');
          } else {
            path('#adc875',[a,y-2],[a-5,y-11],[a-1,y-9],[a+1,y-5],[a+6,y-11],[a+5,y-4]);
          }
        }
        box(x-2,y-2,74,7,'#875232');box(x-3,y-3,76,2,'#efb87a');
      }
    }
    box(0,105,268,11,'#172d33');
    glow(207,16,75,'#eed1948a');line('#111a1d',2,207,0,207,16);disk(207,19,6,'#ffeaa3');
    person(188,104,38,10,'work','farmer','tray',-1);
    person(235,104,32,8,'work','hauler','load',-1);
  } else if(id==='infirmerie') {
    box(0,0,268,116,grad('#315351','#112e35'));
    for (let i=0;i<14;i++)line('#284144',1,21*i,0,21*i,106);
    for (let j=0;j<6;j++)line('#162b324f',1,0,10+j*19,268,10+j*19);
    // Warm island of light on a treatment bay, with a pharmacy behind it.
    box(7,22,82,72,'#203c40');box(10,25,76,61,'#567572');
    for(let i=0;i<3;i++){
      const y=43+i*19;
      box(9,y,79,2,'#b7b79d');
      for (let j=0;j<7;j++) {
        const x=14+j*10, h=6+(i*7+j*3)%7;
        if ((i+j)%5===0)continue;
        box(x,y-h,7,h,j%3===0?'#ab7662':'#bbc7ae');
        box(x+1,y-h-2,5,2,'#2a3a37');box(x,y-h+3,7,3,'#e6d9ac');
      }
    }
    line('#d6d1b3',1.5,209,94,209,15,230,15,230,21);
    box(223,21,14,22,'#bbd7c6');box(225,30,10,11,'#6faca7');
    line('#a0c6b7',1,230,43,230,50,224,59,221,69);
    box(158,20,30,30,'#203f42');box(159,21,28,28,'#608c7b');
    box(170,25,6,20,'#f1e7c7');box(163,32,20,6,'#f1e7c7');
    for(const x of [156,249])line('#c9c4a8',3,x,60,x,104);
    box(154,85,98,6,'#192e33');box(157,80,91,5,'#c7bd98');
    path('#87a89a',[157,78],[170,68],[198,70],[220,66],[247,76],[247,81],[157,81]);
    path('#f7e1b5',[216,75],[231,59],[248,59],[248,75]);
    box(0,105,268,11,'#183739');
    glow(130,20,98,'#ffdea280');line('#131f24',1.6,130,0,130,16);
    disk(130,22,5,'#fff0c2');path('#ba9458',[124,14],[136,14],[144,22],[116,22]);
    person(130,104,40,1,'work','medic','care');
    person(83,103,34,5,'walk','hauler');
  } else {
    box(0,0,268,116,grad('#f4a365','#3b4561'));
    glow(166,60,101,'#ffc56c');disk(166,60,29,'#ffe6a5');
    for(let i=0;i<6;i++) box((i*73)%257-44,32+i*8,80+i*7,1.4,'#ffe2af42');
    for (let i=0;i<26;i++) {
      const h=7+(i*19)%18;box(i*11,82-h,9,h,'#4e4342ae');
    }
    for (const x of [38,227]) {
      path('#514743',[x-27,89],[x-11,49],[x-12,29],[x+12,29],[x+11,49],[x+27,89]);
      box(x-14,28,28,3,'#403133');
    }
    path('#27363c',[0,65],[48,75],[136,81],[208,69],[268,67],[268,118],[0,118]);
    path('#d39e67',[142,79],[162,79],[227,116],[25,116]);
    path('#162931',[0,78],[53,82],[148,100],[169,116],[0,116]);
    person(94,103,30,9,'walk','tech');person(126,104,26,5,'carry','hauler');
    person(162,100,21,11,'walk','farmer');
  }
  c.restore();
}
