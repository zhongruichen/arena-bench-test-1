import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PLACES } from '../src/data.mjs';
import { battleSpec, newCampaign } from '../src/campaign.mjs';
import { BattleSimulation, guardStops } from '../src/battle-sim.mjs';
import { BRIDGE, KEEP, FIELD_LIMIT, combatWaypoint, fieldHeight, inKeep, keepWall, lineClear, moveActor, walkHeight } from '../src/battle-world.mjs';
import { buildScenery } from '../src/battle-scenery.mjs';
import { addArrows, BattleModels, shadowGeometry } from '../src/battle-models.mjs';
import { BattleCamera, battleLighting } from '../src/battle-render.mjs';
import { cameraMatrix, dot3, MeshBatch } from '../src/geometry.mjs';

const duel=()=>new BattleSimulation(battleSpec(newCampaign(),'practice'));
const raid=()=>new BattleSimulation(battleSpec(newCampaign(),'raid','raiders'));
const clock=1/60;

test('frontal guard mirrors lateral attacks; mismatches, reach and rear angles matter',()=>{
  const sim=duel(), p=sim.player, foe=sim.enemies[0];
  Object.assign(foe,{x:0,z:p.z+1.65,yaw:Math.PI,guard:'left'});
  sim.grid.rebuild(sim.actors);
  const full=foe.hp;
  assert(guardStops('left','right'));assert(!guardStops('right','right'));
  sim.impact(p,{direction:'right'});assert.equal(foe.hp,full);
  foe.guard='right';sim.impact(p,{direction:'right'});assert(foe.hp<full);
  let before=foe.hp;
  foe.z=p.z+3.3;sim.grid.rebuild(sim.actors);
  sim.impact(p,{direction:'up'});assert.equal(foe.hp,before);
  foe.z=p.z+1.65;foe.yaw=0;foe.guard='up';sim.grid.rebuild(sim.actors);
  sim.impact(p,{direction:'up'});assert(foe.hp<before);
});

test('strike windup, stamina, mount speed and recovery are visible simulation state',()=>{
  const sim=duel(), p=sim.player;
  assert(sim.beginAttack(p,'up'));assert.equal(p.stamina,81);
  assert(!sim.beginAttack(p,'right'));
  for(let n=0;n<15;n++)sim.tick(clock,{});
  assert.equal(p.attack.resolved,false);
  for(let n=0;n<7;n++)sim.tick(clock,{});
  assert.equal(p.attack.resolved,true);
  for(let n=0;n<50;n++)sim.tick(clock,{});
  assert.equal(p.attack,null);assert(p.stamina>90);
  sim.mount();assert(p.mounted);
  const z=p.z;sim.tick(clock,{forward:1});assert(p.z-z>p.speed*clock);
  p.stamina=2;p.cool=0;assert(!sim.beginAttack(p,'left'));
  assert(sim.drainEvents().some(e=>e.type==='tired'));
});

test('projectiles fly and collide over multiple ticks; high guard can catch an arrow',()=>{
  const sim=raid();const bow=sim.allies.find(a=>a.type==='archer'), target=sim.enemies[0];
  Object.assign(bow,{x:0,z:-4});Object.assign(target,{x:0,z:9,vx:0,vz:0,yaw:Math.PI});
  for(const a of sim.actors)if(a!==bow&&a!==target)a.z=80;
  sim.grid.rebuild(sim.actors);
  const hp=target.hp;target.guard='up';
  sim.looseArrow(bow,target,13);assert.equal(sim.arrows.length,1);
  for(let n=0;n<75&&sim.arrows.length;n++)sim.updateArrows(clock);
  assert.equal(target.hp,hp);
  // Make the second shot deterministic and remove the veteran's automatic shield roll.
  target.type='militia';target.guard=null;sim.random=()=>.5;
  sim.looseArrow(bow,target,13);
  for(let n=0;n<75&&sim.arrows.length;n++)sim.updateArrows(clock);
  assert(target.hp<hp);
});

test('a player bow draws, fires with camera pitch, and switches to a backup sword',()=>{
  const s=newCampaign();s.equipped.Weapon='longbow';
  const spec=battleSpec(s,'practice');assert.equal(spec.arrows,24);
  const sim=new BattleSimulation({...spec,arrows:1});
  const p=sim.player, foe=sim.enemies[0];
  Object.assign(foe,{x:p.x+.29,z:p.z+10,speed:0,type:'militia'});
  sim.random=()=>.5;
  const hp=foe.hp;
  sim.tick(clock,{guard:true,attack:true,aimPitch:-.13});
  assert(p.bowShot);assert.equal(p.guard,null);assert(p.aim);assert.equal(p.arrowsLeft,1);
  for(let n=0;n<70;n++)sim.tick(clock,{guard:true,aimPitch:-.13});
  assert.equal(p.arrowsLeft,0);assert.equal(p.weapon,'blade');assert.equal(p.damage,spec.backupPower);
  assert(foe.hp<hp);assert(sim.drainEvents().some(e=>e.text.includes('Quiver empty')));
});

test('formation orders drive deterministic battles with idempotent outcomes',()=>{
  function run(){
    const sim=raid();sim.command('follow');assert.equal(sim.order,'follow');
    for(let i=0;i<8;i++)sim.tick(clock,{forward:1});
    sim.command('hold');assert.equal(sim.hold.z,sim.player.z);
    sim.command('charge');
    for(let n=0;n<60*48&&!sim.result;n++)sim.tick(clock,{});
    assert.equal(sim.result.outcome,'victory');assert.equal(sim.result.enemyDown,14);
    assert.equal(sim.finish('retreat'),sim.result);assert.equal(sim.tick(clock,{}),sim.result);
    return sim.result;
  }
  assert.deepEqual(run(),run());
});

test('siege routing and collisions permit the gate, block the curtain and preserve world limits',()=>{
  const p={x:8,z:KEEP.front-2,xOld:8};moveActor(p,0,1.9,'siege');
  assert(p.z<KEEP.front-1);assert(keepWall(8,KEEP.front));
  const centered={x:0,z:KEEP.front-2};moveActor(centered,0,5,'siege');
  assert(inKeep(centered));assert(!keepWall(0,KEEP.front));
  const goal={x:8,z:KEEP.front+5};assert.equal(combatWaypoint(p,goal,'siege').x,0);
  assert(!lineClear(p,goal,'siege'));assert(lineClear({x:0,z:14},centered,'siege'));
  moveActor(p,200,-900,'siege');assert.equal(p.x,FIELD_LIMIT);assert.equal(p.z,-FIELD_LIMIT);
  assert(walkHeight(BRIDGE.x,BRIDGE.z,'raid')>fieldHeight(BRIDGE.x,BRIDGE.z,'raid')+1);
  assert.equal(walkHeight(0,0,'raid'),fieldHeight(0,0,'raid'));
});

test('large siege advances both lines without invalid coordinates or skipped actors',()=>{
  const s=newCampaign(), keep=PLACES.blackstone;
  Object.assign(s,{renown:200,position:{x:keep.x,y:keep.y}, troops:{militia:22,footman:28,archer:27,rider:17}});
  s.markets.blackstone.garrison=96;
  const sim=new BattleSimulation(battleSpec(s,'siege','blackstone'));
  const count=sim.actors.length;assert.equal(count,189);sim.command('charge');
  const front=sim.allies[0].z;
  for(let i=0;i<360&&!sim.result;i++)sim.tick(clock,{});
  assert.equal(sim.actors.length,count);assert(sim.allies[0].z>front);
  for(const a of sim.actors) {
    assert(Number.isFinite(a.x)&&Number.isFinite(a.z)&&Math.abs(a.x)<=FIELD_LIMIT&&Math.abs(a.z)<=FIELD_LIMIT);
    assert(a.hp<=a.maxHp&&a.hp>=0);
  }
});

test('terrain, actor geometry and camera matrices are finite in every scene',()=>{
  for(const style of ['raid','siege','practice','arena']){
    const { solid,water }=buildScenery(style,'Autumn',true);
    assert(solid.length>250000);assert.equal(solid.length%30,0);assert(solid.every(Number.isFinite));
    assert.equal(Boolean(water.length),style==='raid');assert(water.every(Number.isFinite));
  }
  const sim=raid();const batch=new MeshBatch(1),models=new BattleModels(batch);
  const p=sim.player, cam=new BattleCamera().update(sim,clock,0,true);
  assert(Math.abs(dot3(cam.forward,cam.up))<1e-7);
  const transform=cameraMatrix(cam,16/9);
  assert.equal(transform.length,16);assert(transform.every(Number.isFinite));
  const target=cam.eye.map((v,i)=>v+cam.forward[i]*12);
  const project=row=>target.reduce((n,v,i)=>n+v*transform[row+i*4],transform[12+row]);
  assert(Math.abs(project(0))<1e-5);assert(Math.abs(project(1))<1e-5);assert(Math.abs(project(3)-12)<1e-5);
  for(const a of sim.actors)models.draw(a,walkHeight(a.x,a.z,'raid'),'raid',12);
  addArrows(batch,[{x:0,y:1,z:10,vx:1,vy:.3,vz:31}]);
  assert(batch.buffer().every(Number.isFinite));assert(batch.length>50000);
  assert(shadowGeometry([p],sim.spec.kind).every(Number.isFinite));
  assert(battleLighting(11).ambient>battleLighting(2).ambient);
});
