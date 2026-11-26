const THREE = require('../vendor/three.min.js');
const data = [
 {t:0,suns:[[-7.76,1.827,0.665],[7.76,-1.827,-0.665],[0,0,0]],p:[13.749,0,-14.744],g:[30.35,-8.867,-28.255]},
 {t:2,suns:[[-4.114,2.551,0.966],[8.647,0.081,-0.049],[-4.533,-2.631,-0.917]],p:[15.34,-0.424,-13.098],g:[31.033,-8.996,-27.539]},
 {t:4,suns:[[0.34,-0.297,-0.114],[7.59,1.974,0.582],[-7.931,-1.676,-0.467]],p:[16.751,-0.842,-11.298],g:[31.698,-9.12,-26.807]},
 {t:6,suns:[[4.89,-2.678,-1.107],[3.739,2.436,0.786],[-8.629,0.242,0.321]],p:[17.968,-1.252,-9.365],g:[32.344,-9.239,-26.06]},
 {t:8,suns:[[8.038,-1.522,-0.844],[-0.694,-0.592,-0.191],[-7.343,2.114,1.034]],p:[18.977,-1.647,-7.323],g:[32.972,-9.353,-25.298]},
 {t:10,suns:[[8.608,0.403,-0.241],[-5.338,-2.692,-0.74],[-3.271,2.289,0.981]],p:[19.772,-2.023,-5.195],g:[33.58,-9.461,-24.522]},
 {t:12,suns:[[7.184,2.245,0.43],[-8.202,-1.364,-0.054],[1.018,-0.88,-0.376]],p:[20.347,-2.378,-3.007],g:[34.168,-9.563,-23.733]},
];
const W=1280,H=720;
function proj(pos,cam){const v=new THREE.Vector3(...pos).project(cam);return [Math.round((v.x*0.5+0.5)*W),Math.round((-v.y*0.5+0.5)*H)];}
function makeCam(o){const cam=new THREE.PerspectiveCamera(o.fov,W/H,0.1,6000);const t=new THREE.Vector3(...o.target);const sp=new THREE.Vector3(Math.sin(o.phi)*Math.sin(o.theta),Math.cos(o.phi),Math.sin(o.phi)*Math.cos(o.theta)).multiplyScalar(o.radius);cam.position.copy(t).add(sp);cam.lookAt(t);cam.updateMatrixWorld();return cam;}
function scoreAt(o,d){
 const cam=makeCam(o);
 const S=d.suns.map(s=>proj(s,cam));
 const P=proj(d.p,cam), G=proj(d.g,cam);
 let score=0, bad=0;
 for(const s of S){ if(s[0]<370||s[0]>870||s[1]<110||s[1]>540) bad++; }
 if(P[0]<370||P[0]>910||P[1]<110||P[1]>570) bad++;
 if(G[0]<560||G[0]>920||G[1]<120||G[1]>580) bad++;
 let minSun=1e9;
 for(let i=0;i<3;i++)for(let j=i+1;j<3;j++){const dd=Math.hypot(S[i][0]-S[j][0],S[i][1]-S[j][1]);minSun=Math.min(minSun,dd);score+=dd*0.02;}
 const dPG=Math.hypot(P[0]-G[0],P[1]-G[1]);
 if(dPG<90) bad++;
 // separation sun-planet
 for(const s of S){ if(Math.hypot(s[0]-P[0],s[1]-P[1])<70) bad++; }
 score += minSun*0.5;
 if(bad>0) score -= bad*260;
 return {score,minSun,S,P,G,bad};
}
let best=[];
for(let th=0.2;th<=2.7;th+=0.1) for(let ph=0.75;ph<=1.18;ph+=0.05) for(let R=70;R<=115;R+=5) for(const fov of [38,40,42,44]){
  const o={theta:th,phi:ph,radius:R,target:[10,-3,-8],fov};
  let total=0, ok=true;
  for(const d of data){const r=scoreAt(o,d); total+=r.score*(d.t===0?1.4:1); if(d.t===0&&r.bad>0) ok=false; if(d.t<=6&&r.bad>1) ok=false;}
  if(ok) best.push({total,o});
}
best.sort((a,b)=>b.total-a.total);
for(const b of best.slice(0,12)){ console.log(b.total.toFixed(0), JSON.stringify(b.o)); }
