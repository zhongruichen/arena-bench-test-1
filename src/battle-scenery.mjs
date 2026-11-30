import { MeshBatch, MeshBuilder, boxMesh, color3, latheMesh, unit3 } from './geometry.mjs';
import { BRIDGE, ease, fieldHeight, inKeep, KEEP, mixValue, riverCenter, seedRandom } from './battle-world.mjs';

const white = [1,1,1];
const slab = boxMesh();
const stone = boxMesh(white,5);
const log = latheMesh([[0,0],[0,.94],[1,.63],[1,0]],6,color3('#56412b'));
const rock = latheMesh([[-.29,.65],[.10,1],[.59,.74,.11],[.89,.35,.13],[.90,0,.16]],7,color3('#7a7561'),5);
const crown = latheMesh([[0,0],[.045,.78],[.24,1],[.38,.66],[.63,.65],[.85,.33],[1,0]],7);
const wallTone = color3('#8c7d66');
const warmStone = color3('#918267');
const brownWood = color3('#7e5e3d');
const grassDark = color3('#4f5833');
const stained = (c,t) => c.map((v,i) => v*(.86+t*.25)+(i===0?.012:0));
const terrainNormal = (x,z,kind) => unit3([fieldHeight(x-.33,z,kind)-fieldHeight(x+.33,z,kind),.66,fieldHeight(x,z-.33,kind)-fieldHeight(x,z+.33,kind)]);

function createGround(kind, season) {
  const mesh = new MeshBuilder();
  const palette = { Winter: ['#677057','#a09d83','#504f3d'], Spring: ['#50613b','#84804d','#716548'], Summer: ['#626341','#9e9055','#776a49'], Autumn: ['#615a39','#a48b54','#6e6245'] }[season] ?? ['#56603b','#828455','#78684c'];
  const low = color3(palette[0]), meadow = color3(palette[1]), dirt = color3(palette[2]);
  const colorAt = (x,z) => {
    const rip = .48 + .22*Math.sin(x*.11 + z*.032) + .15*Math.cos(z*.17-x*.023) + .09*Math.sin(x*.56+z*.48);
    let color = low.map((v,i) => mixValue(v,meadow[i],rip));
    const route = kind === 'siege' ? Math.abs(x - Math.sin(z*.05)*2) : Math.abs(x - Math.sin(z*.035 + 1.5)*13 + .14*z);
    let dry = 1-ease((route-1.8)/2.9);
    if (kind === 'raid') dry = Math.max(dry,1-ease((Math.abs(x-riverCenter(z))-3.1)/5.4));
    if (inKeep({x,z}) && kind === 'siege') dry = .93;
    color = color.map((v,i) => mixValue(v,dirt[i],dry*.95));
    return color;
  };
  // A finer central mesh preserves the brook banks and courtyard edges near the player.
  const axis = [-250,-220,-194,-171,-151,-135,-123,-114,...Array.from({length:73},(_,i) => (i-36)*3),114,123,135,151,171,194,220,250];
  const rings = axis.map(z => axis.map(x => ({ p: [x,fieldHeight(x,z,kind),z], n: terrainNormal(x,z,kind), c: colorAt(x,z) })));
  const tri = (a,b,c) => mesh.tri(a.p,b.p,c.p,white,1,[a.n,b.n,c.n],[a.c,b.c,c.c]);
  for (let j=0;j<axis.length-1;j++) for (let i=0;i<axis.length-1;i++) {
    const a=rings[j][i], b=rings[j+1][i], c=rings[j+1][i+1], d=rings[j][i+1];
    tri(a,b,c); tri(a,c,d);
  }
  return mesh.baked();
}

function waterMesh() {
  const m = new MeshBuilder(), color = color3('#627c70');
  for(let z=-243;z<243;z+=3) {
    const c=riverCenter(z), d=riverCenter(z+3);
    m.quad([c-5.75,-1.57,z],[d-5.75,-1.57,z+3],[d+5.75,-1.57,z+3],[c+5.75,-1.57,z],color,6);
  }
  return m.baked();
}

function addTree(batch,x,y,z,scale,rng,season) {
  const yaw = rng()*6.283;
  const tone = season==='Autumn' && rng()>.5 ? [rng()*.20+.45,.35,.16] : [rng()*.1+.18,rng()*.13+.24,rng()*.07+.12];
  const h = (3.9 + rng()*3.7)*scale;
  batch.add(log,x,y,z,yaw,-.055,0,.18*scale,h,.17*scale);
  for (let i=0;i<3;i++) {
    const spread = h * .25 * (1-i*.22);
    batch.add(crown,x+.22*scale*(i%2),y+h*(.20+i*.22),z,yaw+i*.18,0,0,spread,h*.52,spread,stained(tone,.53+i*.2));
  }
}

function fortress(batch, rng) {
  const { front, back, half, gate, height } = KEEP;
  const base=1.16;
  const add=(x,y,z,sx,sy,sz,tone=wallTone,yaw=0) => batch.add(stone,x,y,z,yaw,0,0,sx,sy,sz,tone);
  function masonry(x,z,length,yaw) {
    const alongX=Math.cos(yaw), alongZ=-Math.sin(yaw);
    add(x,base+height*.5-.19,z,length/2,height*.5,1.16,stained(wallTone,.22),yaw);
    const columns=Math.ceil(length/1.65), cw=length/columns;
    for(let j=0;j<8;j++) for(let i=0;i<columns*2;i++) {
      const col=i%columns;
      const f = (col+(j%2?.26:.5))*cw-length/2;
      const sign=i>=columns?1:-1;
      const bx=x+alongX*f-alongZ*sign*1.13, bz=z+alongZ*f+alongX*sign*1.13;
      add(bx,base+.40+j*.80,bz,cw*.48,.385,.088+rng()*.11,stained(wallTone,rng()),yaw);
    }
    for(let i=0;i<columns;i++) {
      const f = (i+.51)*cw-length/2;
      add(x+alongX*f,base+height+.31,z+alongZ*f,cw*.31,.45,1.21,stained(warmStone,rng()),yaw);
    }
    add(x,base+height-.56,z,length/2,.12,1.28,stained(warmStone,.43),yaw);
  }
  masonry(-(half+gate)/2,front,half-gate,0);
  masonry((half+gate)/2,front,half-gate,0);
  masonry(0,back,half*2,0);
  masonry(-half,(front+back)/2,back-front,Math.PI*.5);
  masonry(half,(front+back)/2,back-front,Math.PI*.5);
  const arch = new MeshBuilder();
  for (let j=0;j<12;j++) {
    const a=j*Math.PI/12,b=(j+1)*Math.PI/12;
    const p=(r,t,z) => [Math.cos(t)*r,base+3.25+Math.sin(t)*r*.6,z];
    arch.quad(p(gate+.02,a,front-1.18),p(gate+.02,b,front-1.18),p(gate+.83,b,front-1.18),p(gate+.83,a,front-1.18),stained(warmStone,.35+rng()*.5),5);
  }
  batch.add(arch.baked());
  add(0,base+6.45,front,gate,.31,1.17,warmStone);
  for(const x of [-half,half,-7.1,7.1]) for(const z of (Math.abs(x)===half?[front,back]:[front])) {
    const height=9.4+(Math.abs(x)===half?1.75:.2);
    const tower=latheMesh([[0,0],[0,2.85],[.17,2.85],[.28,2.59],[.94,2.52],[.96,2.85],[1,2.85],[1,0]],10,stained(wallTone,rng()),5);
    batch.add(tower,x,base,z,.314,0,0,1,height,1);
    for(let i=0;i<10;i++) {
      const a=i*Math.PI*.2+.314;
      add(x+Math.sin(a)*2.37,base+height+.37,z+Math.cos(a)*2.37,.58,.46,.46,stained(warmStone,rng()),a);
    }
    add(x,base+height-2.4,z-2.51,.13,.73,.034,[.18,.16,.121]);
    add(x,base+height-4.9,z-2.57,.12,.42,.035,[.19,.17,.135]);
    if(z===front) {
      const poleY=base+height+1.5;
      batch.add(log,x,poleY-1.7,z,0,0,0,.058,3.4,.058);
      const pennant=new MeshBuilder();
      for(let j=0;j<7;j++) {
        const u=j/7,v=(j+1)/7;
        const p=(t,w) => [x+t*2.35,poleY+1.35-w*(.95-t*.26)+Math.sin(t*6)*.12,z+Math.sin(t*10)*.21];
        const col=wool(j);
        pennant.quad(p(u,0),p(v,0),p(v,1),p(u,1),col,3);
      }
      batch.add(pennant.baked());
    }
  }
  for(const [x,z,w,h] of [[-16,48,4.7,3.1],[14,49,4.6,3.4],[-12,58,5.1,3.6]]) {
    add(x,base+h/2,z,w,h/2,2.8,[.32,.28,.20]);
    const roof=new MeshBuilder();
    const front=z-3.08,back=z+3.08,left=x-w-.2,right=x+w+.2,y=base+h;
    roof.quad([left,y,front],[x,y+2.4,front],[x,y+2.4,back],[left,y,back],color3('#70513a'),5);
    roof.quad([x,y+2.4,front],[right,y,front],[right,y,back],[x,y+2.4,back],color3('#715340'),5);
    roof.tri([left,y,front],[right,y,front],[x,y+2.4,front],color3('#564837'),5);
    batch.add(roof.baked());
  }
}
const wool = j => j === 2 || j === 3 ? [.67,.44,.26] : [.53,.23,.15];

function bridge(batch,kind) {
  const { x,z }=BRIDGE, wood = color3('#746348');
  for(let i=0;i<29;i++) batch.add(slab,x-7+i*.51,-.34,z,0,0,0,.246,.114,2.49,stained(wood,.33+Math.sin(i)*.30));
  for(let i=0;i<2;i++){
    const zz=z+(i*2-1)*2.46;
    batch.add(slab,x,.64,zz,0,0,0,7.13,.063,.087,brownWood);
    for(let j=0;j<7;j++) batch.add(slab,x-7+j*2.32,.05,zz,0,0,0,.093,.65,.105,brownWood);
  }
  // Approach ramps match the shape of the riverbank.
  const m = new MeshBuilder();
  for(const sign of [-1,1]) {
    const a=x+sign*7,b=x+sign*9.8,low=fieldHeight(b,z,kind)+.08;
    m.quad([a,-.22,z-2.18],[a,-.22,z+2.18],[b,low,z+2.18],[b,low,z-2.18],wood,5);
  }
  batch.add(m.baked());
}

export function buildScenery(kind, season, lowDetail = false) {
  const solid = new MeshBatch(98000);
  const rng=seedRandom(kind==='raid'?37671:kind==='siege'?6051:40816);
  const grass = new MeshBuilder();
  solid.add(createGround(kind,season));
  if(kind==='siege') fortress(solid,rng);
  if(kind==='raid') bridge(solid,kind);
  if(['practice','arena'].includes(kind)) {
    // A practice enclosure leaves enough maneuvering room to test all four strikes.
    for(const row of [-51,3]) for(let t=-21;t<=21;t+=3) {
      if(Math.abs(t)<5 && row===3) continue;
      const y=fieldHeight(t,row,kind);
      solid.add(slab,t,y+.61,row,0,0,0,.082,.69,.087,brownWood);
      solid.add(slab,t+1.5,y+.77,row,0,0,0,1.46,.061,.053,brownWood);
      solid.add(slab,t+1.5,y+.43,row,0,0,0,1.46,.059,.053,brownWood);
    }
  }
  const treeCount=lowDetail?185:285;
  for(let i=0;i<treeCount;i++) {
    const x=(rng()-.5)*379,z=(rng()-.5)*350;
    const dist=Math.hypot(x,z*.87);
    if(dist<33 || (Math.abs(x)<26 && Math.abs(z)<85)) continue;
    if(kind==='siege' && (inKeep({x,z}) || (Math.abs(x)<29 && z>17 && z<75))) continue;
    if(kind==='raid' && Math.abs(x-riverCenter(z))<8.3) continue;
    if(dist<91 && Math.sin(x*.087+z*.07)>.20) continue;
    addTree(solid,x,fieldHeight(x,z,kind)-.1,z,.72+rng()*1.12,rng,season);
  }
  for(let i=0;i<(lowDetail?93:154);i++) {
    const x=(rng()-.5)*235,z=(rng()-.5)*230;
    if(kind==='siege' && Math.abs(x)<30 && z>13 && z<74) continue;
    const s=.22+rng()*1.7;
    solid.add(rock,x,fieldHeight(x,z,kind)-.18,z,rng()*6.28,rng()*.20,0,s,s*.69,s*.83,stained(white,rng()));
  }
  for(let i=0;i<(lowDetail?1500:3300);i++) {
    const x=(rng()-.5)*201,z=(rng()-.5)*194;
    if(kind==='siege' && inKeep({x,z})) continue;
    if(kind==='raid' && Math.abs(x-riverCenter(z))<5.9) continue;
    if(rng()*.55>Math.cos(x*.09-z*.02)*.40+.48) continue;
    const y=fieldHeight(x,z,kind), h=.16+rng()*.37, a=rng()*6.28, u=Math.sin(a)*.10, v=Math.cos(a)*.10;
    const col = stained(grassDark,rng()), tip = col.map((f,k)=>f+(k===0?.16:.088));
    grass.tri([x-u,y,z-v],[x+u,y,z+v],[x+u*2.2,y+h,z+v*.55],col,3,[[0,1,0],[0,1,0],[.3,1,.2]],[col,col,tip]);
    grass.tri([x-v*.34,y,z+u*.38],[x+v*.38,y,z-u*.39],[x+v*.99,y+h*.74,z-u*.92],col,3,[[0,1,0],[0,1,0],[.3,1,.2]],[col,col,tip]);
  }
  solid.add(grass.baked());
  return { solid: solid.buffer(), water: kind==='raid'?waterMesh():new Float32Array() };
}
