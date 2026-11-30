import { MeshBuilder, boxMesh, color3, latheMesh } from './geometry.mjs';
import { clampValue, ease, mixValue, walkHeight } from './battle-world.mjs';

const steel = color3('#8b9693'), lightSteel = color3('#cad0c5'), leather = color3('#503c28'), dark = color3('#2c2b23');
const brass = color3('#be9a59'), white = color3('#ededcd'), walnut = color3('#60412a');
const ochre = color3('#aa7e43'), skin = color3('#bea177'), hide = color3('#543627');
const box = boxMesh();
const steelBox = boxMesh(lightSteel, 2);
const ball = latheMesh([[-1,0],[-.8,.6],[-.39,.91],[.12,1],[.63,.78],[1,0]], 8, [1,1,1], 0, true);
const smallBall = latheMesh([[-1,0],[-.62,.76],[.08,1],[.63,.76],[1,0]], 6, [1,1,1], 0, true);
const tube = latheMesh([[-1,0],[-1,.87],[1,1],[1,0]], 6);
const helmet = latheMesh([[-.20,0],[-.20,.99],[-.04,1],[.37,.96],[.75,.71],[1,.10],[1,0]], 8, steel, 2);
const helmLip = latheMesh([[-.18,1],[-.07,1.06],[0,1.06]], 8, lightSteel, 2);
const mailSkirt = latheMesh([[-1,1],[1,.78],[1,0]], 8, [1,1,1], 2);
const breastplate = latheMesh([[-1,0],[-1,.77],[-.53,.83],[.55,1],[.88,.83],[1,0]], 8, [1,1,1], 2);
const clothBody = latheMesh([[-1,0],[-1,.77],[.53,1],[.84,.83],[1,0]], 6);

function swordMesh(length, axe) {
  const b = new MeshBuilder();
  if (axe) {
    b.quad([.02,.33,-.035],[.26,.28,-.035],[.31,.66,-.035],[.02,.59,-.035],steel,2);
    b.quad([.02,.59,.035],[.31,.66,.035],[.26,.28,.035],[.02,.33,.035],lightSteel,2);
    b.quad([.26,.28,-.035],[.26,.28,.035],[.31,.66,.035],[.31,.66,-.035],lightSteel,2);
  } else {
    const A = [-.059,.16,0], B = [0,.16,-.019], C = [.059,.16,0], D = [0,.16,.019];
    const E = [-.045,length-.16,0], F = [0,length-.16,-.013], G = [.045,length-.16,0], H = [0,length-.16,.013], tip = [0,length,0];
    for (const [i,j,k,l,c] of [[A,B,F,E,steel],[B,C,G,F,lightSteel],[C,D,H,G,steel],[D,A,E,H,lightSteel]]) {
      b.quad(i,j,k,l,c,2); b.tri(l,k,tip,c,2);
    }
  }
  return b.baked();
}
const sword = swordMesh(.94, false), longSword = swordMesh(1.18, false), axeHead = swordMesh(.8, true);

function shieldMesh() {
  const edge = new MeshBuilder(), face = new MeshBuilder(), emblem = new MeshBuilder();
  const outline = [[-.32,.37],[.32,.37],[.32,.07],[.24,-.20],[0,-.4],[-.24,-.2],[-.32,.07]];
  const at = ([x,y], z) => [x,y,z - Math.abs(x) * .16];
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i], b = outline[(i + 1) % outline.length];
    edge.quad(at(a,.038),at(b,.038),at(b,-.012),at(a,-.012),brass,2);
    face.tri([0,0,.055],at(b,.039),at(a,.039),[1,1,1],0);
    const c = a.map(v => v * .91), d = b.map(v => v * .91);
    edge.quad(at(a,.041),at(c,.043),at(d,.043),at(b,.041),brass,2);
  }
  const A = [0,.25,.061], B = [-.12,.005,.054], C = [0,-.22,.061], D = [.12,.005,.054];
  emblem.tri(A,B,C,white,0).tri(A,C,D,brass,2);
  return { edge: edge.baked(), face: face.baked(), emblem: emblem.baked() };
}
const shield = shieldMesh();

function bowMesh() {
  const m = new MeshBuilder();
  const curve = [[0,-.64,0],[0,-.47,.19],[0,-.24,.29],[0,0,.33],[0,.24,.29],[0,.47,.19],[0,.64,0]];
  for (let i = 1; i < curve.length; i++) {
    const a = curve[i - 1], b = curve[i];
    m.quad([-.022,a[1],a[2]],[.022,a[1],a[2]],[.018,b[1],b[2]],[ -.018,b[1],b[2]], ochre);
    m.quad([0,a[1],a[2]-.022],[0,b[1],b[2]-.022],[0,b[1],b[2]+.018],[0,a[1],a[2]+.018],walnut);
  }
  m.quad([0,-.64,0],[.009,-.64,0],[.009,.64,0],[0,.64,0],white);
  m.quad([0,-.64,-.009],[0,-.64,0],[0,.64,0],[0,.64,-.009],white);
  return m.baked();
}
const bow = bowMesh();

function pennantMesh() {
  const m = new MeshBuilder();
  const columns = 11, rows = 4;
  const p = (u,v) => [-u * 1.24, .69 - v * .63 + Math.sin(u * 4.4) * .10, Math.sin(u * 9) * u * .14];
  for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
    // Swallowtail edge, light selvage, and a lozenge charge woven into the cloth.
    if (i >= columns - 2 && (j === 1 || j === 2)) continue;
    let c = [1,1,1];
    if (j === 0 || j === rows - 1) c = [.94,.87,.69];
    if (Math.abs(i - 4) + Math.abs(j - 1.5) < 2.55) c = [1.47,1.41,.78];
    const a = p(i/columns,j/rows), b = p((i+1)/columns,j/rows), c0 = p((i+1)/columns,(j+1)/rows), d = p(i/columns,(j+1)/rows);
    m.quad(a,b,c0,d,c,3);
  }
  return m.baked();
}
const flag = pennantMesh();

const allTints = {
  ally: { tabard: color3('#605737'), shield: color3('#786444'), trim: '#b3a06d' },
  player: { tabard: color3('#4f644f'), shield: color3('#374e47'), trim: '#d2b378' },
  enemy: { tabard: color3('#754637'), shield: color3('#824b36'), trim: '#b67856' },
};
const trimTints = Object.fromEntries(Object.entries(allTints).map(([k,t]) => [k,color3(t.trim)]));

class Rig {
  constructor(batch) { this.b = batch; }
  position(x,y,z,yaw) { this.x=x; this.y=y; this.z=z; this.yaw=yaw; this.c=Math.cos(yaw); this.s=Math.sin(yaw); }
  add(mesh,x,y,z,sx,sy,sz,tint,pitch=0,roll=0,twist=0) {
    this.b.add(mesh,this.x+x*this.c+z*this.s,this.y+y,this.z-x*this.s+z*this.c,this.yaw+twist,pitch,roll,sx,sy,sz,tint);
  }
}

function link(rig, mesh, a, b, radius, tint, depth = radius) {
  const dx = b[0]-a[0], dy = b[1]-a[1], dz = b[2]-a[2];
  const len = Math.hypot(dx,dy,dz);
  if (len < .001) return;
  rig.add(mesh,(a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5,radius,len*.55,depth,tint,Math.atan2(dz,dy),-Math.asin(clampValue(dx/len,-1,1)));
}

function horse(r, a, bob, ornate) {
  const base = a.player ? hide : a.healColor > .58 ? walnut : a.healColor > .25 ? dark : leather;
  r.add(ball,0,1.22+bob,-.12,.45,.49,1.18,base,-.04);
  r.add(smallBall,0,1.22+bob,-.77,.47,.49,.56,base);
  r.add(ball,0,1.56+bob,.68,.285,.66,.40,base,.53);
  r.add(smallBall,0,1.53+bob,.41,.36,.47,.40,base);
  r.add(ball,0,1.98+bob,1.14,.24,.28,.45,base,-.48);
  r.add(smallBall,0,1.79+bob,1.46,.20,.19,.29,base,-.47);
  r.add(smallBall,0,1.73+bob,1.58,.182,.133,.19,dark,-.45);
  r.add(smallBall,0,1.97+bob,.81,.135,.53,.27,dark,.49);
  r.add(smallBall,0,1.23+bob,-1.25,.125,.79,.21,dark,-.41+Math.sin(a.phase)*.12,Math.cos(a.phase*.8)*.15);
  for (const side of [-1,1]) {
    r.add(tube,side*.12,2.27+bob,1.05,.072,.16,.094,base,.2,side*-.19);
    if (ornate) {
      r.add(smallBall,side*.192,2.03+bob,1.29,.037,.039,.059,dark);
      r.add(box,side*.205,1.89+bob,1.33,.023,.253,.032,leather,-.4);
      r.add(box,side*.235,1.73+bob,1,.026,.033,.42,leather,-.19);
    }
    for (const fore of [-1,1]) {
      const phase = a.phase + (side === fore ? 0 : Math.PI) + (fore > 0 ? .3 : -.3);
      const stride = Math.min(1,a.speedNow / 5.2);
      const z = fore > 0 ? .63 : -.78;
      const swing = Math.sin(phase) * stride;
      const knee = [side*.29,.56+bob*.4,z+swing*.24 + (fore > 0 ? 0 : .17)];
      const hoof = [side*.30,.095+Math.max(0,Math.cos(phase))*.37*stride,z+swing*.50];
      link(r,tube,[side*.28,1.19+bob,z],knee,fore>0?.105:.14,base);
      link(r,tube,knee,hoof,.068,base);
      r.add(tube,hoof[0],hoof[1],hoof[2]+.035,.104,.092,.136,dark);
    }
  }
  r.add(box,0,1.61+bob,-.25,.405,.074,.43,ornate ? allTints.player.shield : walnut);
  r.add(smallBall,0,1.67+bob,-.23,.32,.106,.36,leather);
  r.add(box,0,1.32+bob,-.17,.459,.05,.068,leather);
}

export class BattleModels {
  constructor(batch) { this.rig = new Rig(batch); }
  draw(a, terrain, kind, viewDistance) {
    const r = this.rig;
    const close = a.player || viewDistance < 30;
    const distant = viewDistance > 66;
    const dead = a.hp <= 0;
    const move = dead ? 0 : Math.min(1,a.speedNow/4.3);
    const bob = Math.cos(a.phase * 2) * move * (a.mounted ? .041 : -.025);
    if (dead && a.deadAge > 38) return;
    r.position(a.x, terrain, a.z, a.visualYaw + (dead ? .6 : 0));
    if (a.mounted && !dead) horse(r,a,bob,close);
    if (!dead) r.position(a.x,terrain+(a.mounted ? 1.28 : 0)+bob,a.z,a.visualYaw);
    const tintKey = a.player ? 'player' : a.side > 0 ? 'ally' : 'enemy';
    const tint = allTints[tintKey], trim = trimTints[tintKey];
    const armored = a.player || a.type === 'footman' || a.type === 'rider';
    const choose = armored ? breastplate : clothBody;
    const bodyColor = armored && !a.player ? [tint.tabard[0]+.14,tint.tabard[1]+.14,tint.tabard[2]+.13] : tint.tabard;
    if (dead) {
      const fall = ease(a.deadAge / .42);
      r.add(choose,0,mixValue(1.17,.30,fall),-.18,.315,.40,.212,bodyColor,-fall*1.47);
      r.add(helmet,0,mixValue(1.65,.28,fall),-.33-fall*.54,.213,.30,.226,undefined,-fall*1.42);
      r.add(tube,0,mixValue(.6,.21,fall),fall*.37,.162,.53,.12,dark,fall*1.48,.1);
      return;
    }
    const ready = a.attack ? clampValue(a.attack.elapsed/a.attack.delay,0,1) : 0;
    const followThrough = a.attack ? ease((a.attack.elapsed-a.attack.delay+.085)/.31) : 0;
    const strike = a.attack ? ready - followThrough : 0;
    const recoil = a.flinch * .61;
    const isBow = a.type === 'archer' || a.weapon === 'longbow';
    const draw = a.bowShot ? ease(a.bowShot.elapsed / a.bowShot.delay) : a.aim ? .30 : 0;
    r.add(choose,0,1.20,0,.33,.36,.223,bodyColor,-move*.10+recoil,.03*Math.sin(a.phase));
    if (!distant) {
      r.add(mailSkirt,0,.89,0,.285,.151,.19,armored ? steel : tint.tabard);
      r.add(box,0,.974,0,.28,.057,.195,leather);
      r.add(box,0,.975,.207,.051,.055,.023,brass);
      if (armored) {
        r.add(box,0,1.273,.212,.131,.205,.018,tint.tabard,.15);
        r.add(box,0,1.34,.233,.039,.037,.012,trim,0,.785);
      }
    }
    r.add(smallBall,0,1.66,.015,.162,.226,.172,skin,recoil);
    r.add(helmet,0,1.70,.004,.197,.248,.211,isBow ? [.7,.65,.52] : undefined,recoil);
    if (close) {
      r.add(helmLip,0,1.70,.004,.20,.256,.212);
      r.add(box,0,1.627,.19,.127,.029,.024,dark);
      r.add(steelBox,0,1.585,.217,.029,.084,.023);
      r.add(box,0,1.526,.165,.118,.06,.081,leather);
      if (a.player) {
        r.add(smallBall,0,1.93,-.01,.047,.172,.113,trim,-.39);
        r.add(smallBall,0,1.99,-.112,.046,.078,.145,trim,-.44);
      }
    }
    for (const side of [-1,1]) {
      const wave = Math.sin(a.phase+(side>0?0:Math.PI)) * move;
      const hip = [side*.165,.887,0];
      const knee = [side*(a.mounted?.36:.15),a.mounted ? .48 : .451+Math.max(0,wave)*.058,a.mounted?.24 : wave*.195];
      const boot = [side*(a.mounted?.466:.155),a.mounted?.105 : .092+Math.max(0,wave)*.16,a.mounted?-.065 : wave*.30];
      link(r,tube,hip,knee,.124,armored ? steel : tint.tabard);
      if (!distant) r.add(smallBall,knee[0],knee[1],knee[2],.11,.127,.126,armored?steel:leather);
      link(r,tube,knee,boot,.087,dark);
      r.add(smallBall,boot[0],boot[1],boot[2]+.052,.10,.077,.16,leather);
    }
    let handY = .95 + Math.max(0,-Math.sin(a.phase)) * move*.08;
    let handX = .393, handZ = .21, pitch = .51, roll = -.28, twist = 0;
    if (a.attack) {
      switch(a.attack.direction) {
        case 'up': handY += strike*.77; handZ -= strike*.12 - followThrough*.73; pitch = .30 - strike*1.38 + followThrough*2.23; break;
        case 'left': handY += strike*.27; handX = mixValue(.39,-.32,strike)+followThrough*.62; handZ += strike*.18+followThrough*.44; pitch = 1.19; roll = strike*1.42-followThrough*1.55; twist = -.8+2.1*followThrough; break;
        case 'right': handY += strike*.19; handX += strike*.44-followThrough*.63; handZ -= strike*.33-followThrough*.62; pitch = 1.20; roll = -strike*1.62+followThrough*1.23; twist = 1.04-followThrough*2.2; break;
        case 'down': handY += strike*.14; handZ += followThrough*.59-strike*.34; pitch = 1.57; break;
      }
    }
    const guardY = a.guard === 'up' ? 1.59 : a.guard === 'down' ? .83 : 1.24;
    const guardX = a.guard === 'right' ? .12 : -.37;
    const off = [guardX,a.guard?guardY:(isBow?1.28+draw*.25:.99),a.guard?.49:(isBow?.37+draw*.28:.17)];
    const main = isBow && !a.attack && draw>0 ? [.16,1.30+draw*.33,.40-draw*.49] : [handX,handY,handZ];
    for (const [side,hand] of [[-1,off],[1,main]]) {
      const shoulder = [side*.291,1.416,0];
      const elbow = [side*.39,mixValue(1.40,hand[1],.57),mixValue(0,hand[2],.57)-.098];
      if (!distant) r.add(smallBall,shoulder[0],shoulder[1],shoulder[2],.144,.145,.168,armored?steel:tint.tabard);
      link(r,tube,shoulder,elbow,.094,tint.tabard);
      link(r,tube,elbow,hand,.079,armored?steel:tint.tabard);
      if (!distant) r.add(smallBall,hand[0],hand[1],hand[2],.067,.076,.062,skin);
    }
    if (isBow && !a.attack) {
      r.add(bow,off[0],off[1],off[2],1,1,1,undefined,a.player?-.3*a.aimPitch:.13,.22-draw*.19);
      if(a.bowShot&&close)r.add(box,off[0]+.025,off[1]+.035,off[2]+.12-draw*.14,.013,.014,.36,ochre);
    }
    else {
      const blade = a.weapon === 'axe' ? axeHead : a.weapon === 'longblade' ? longSword : sword;
      r.add(blade,main[0],main[1],main[2],1,1,1,undefined,pitch,roll,twist);
      if (!distant) {
        r.add(tube,main[0],main[1],main[2],.032,a.weapon==='axe'?.71:.151,.032,leather,pitch,roll,twist);
        if (a.weapon !== 'axe') r.add(box,main[0],main[1]+.091,main[2]+.073,.128,.028,.032,brass,pitch,roll,twist);
      }
    }
    if (!isBow && (armored || a.type === 'militia')) {
      const x = off[0]-.06, y = off[1]+.13, z = off[2]+.10;
      const pitch = a.guard === 'up' ? -.34 : a.guard === 'down' ? .25 : -.07;
      const turn = a.guard === 'right' ? .31 : a.guard ? -.26 : -.35;
      const lean = a.guard ? 0 : -.16;
      r.add(shield.face,x,y,z,1,1,1,tint.shield,pitch,lean,turn);
      if (!distant) r.add(shield.edge,x,y,z,1,1,1,undefined,pitch,lean,turn);
      if (close) r.add(shield.emblem,x,y,z,1,1,1,undefined,pitch,lean,turn);
    }
    if ((a.id === 1 || a.id === 31 || a.id === 62) && kind !== 'practice' && !a.routed) {
      r.add(tube,-.37,1.96,-.39,.033,1.26,.033,walnut,.06,.04);
      r.add(flag,-.405,2.47,-.48,1,1,1,tint.shield,.06,.015,Math.sin(a.phase*.26)*.19);
    }
  }
}

export function addArrows(batch, projectiles) {
  for (const p of projectiles) {
    const pitch = Math.atan2(Math.hypot(p.vx,p.vz),p.vy);
    const yaw = Math.atan2(p.vx,p.vz);
    batch.add(box,p.x,p.y,p.z,yaw,pitch,0,.015,.30,.015,ochre);
    batch.add(box,p.x+.004,p.y,p.z,yaw,pitch,0,.033,.05,.03,white);
  }
}

export function shadowGeometry(actors, kind) {
  const mesh = new MeshBuilder();
  for (const a of actors) {
    if (a.fled || (a.hp <= 0 && a.deadAge > 38)) continue;
    const scale = a.mounted && a.hp > 0 ? 1.35 : 1;
    const x = a.x + .34 * scale, z = a.z + .43 * scale;
    const n = [0,1,0], col = [.28,0,0], rim = [0,0,0];
    const p = (x,z) => [x,walkHeight(x,z,kind)+.075,z];
    const center = p(x,z);
    for (let i=0;i<9;i++) {
      const u = i*Math.PI*2/9, v=(i+1)*Math.PI*2/9;
      mesh.tri(center,p(x+Math.sin(u)*.9*scale,z+Math.cos(u)*1.12*scale),p(x+Math.sin(v)*.9*scale,z+Math.cos(v)*1.12*scale),col,4,[n,n,n],[col,rim,rim]);
    }
  }
  return mesh.baked();
}
