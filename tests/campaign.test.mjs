import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PLACES, TROOPS } from '../src/data.mjs';
import { ableTotal, battleSpec, calendar, companyLimit, deserialize, foodPrice, hostile, jobReady, nearBattle, newCampaign, perform, rations, reserveArena, serialize, settleBattle, startTravel, stepCampaign, troopTotal, wages, woundedTotal } from '../src/campaign.mjs';
import { advanceAlong, canStand, distance, routeBetween, terrainCost } from '../src/routes.mjs';

const dock = (s,id) => { s.position={x:PLACES[id].x,y:PLACES[id].y};s.location=id; };
const at = id => { const s=newCampaign(); dock(s,id); return s; };
const report=(outcome='victory', down=14, losses={militia:5})=>({outcome,enemyDown:down,allyLosses:losses,personalKills:2,health:62,elapsed:14});

test('initial map is playable and every marked settlement has a route', () => {
  const s=newCampaign();
  assert.equal(troopTotal(s),28); assert.equal(ableTotal(s),26); assert.equal(companyLimit(s),39);
  assert.equal(calendar(s.hours).date,'22 Bloomtide, 1274');
  assert(nearBattle(s,s.parties[0]));
  for (const ref of Object.values(PLACES)) {
    const route=routeBetween(s.position,ref);
    assert(route?.length); assert.deepEqual(route.at(-1),{x:ref.x,y:ref.y});
    let previous=s.position;
    for(const waypoint of route){
      const n=Math.ceil(distance(previous,waypoint)/2.5);
      for(let t=0;t<n;t++)assert(canStand({x:previous.x+(waypoint.x-previous.x)*t/n,y:previous.y+(waypoint.y-previous.y)*t/n}));
      previous=waypoint;
    }
    const position={...s.position};
    assert(advanceAlong(position,route,10000));
    assert.deepEqual(position,{x:ref.x,y:ref.y});
  }
});

test('coast, islands and invalid coordinate inputs are handled without partial mutation',()=>{
  const s=newCampaign(), before=serialize(s);
  for(const p of [{x:0,y:100},{x:Infinity,y:420},{x:490,y:-1},{x:1000,y:300}]) {
    assert.equal(canStand(p),false);
    assert.equal(startTravel(s,p).ok,false);
  }
  assert.equal(serialize(s),before);
  assert.equal(terrainCost({x:0,y:100}),Infinity);
  const island={x:93,y:464};
  assert(canStand(island));assert.equal(routeBetween(s.position,island),null);
  const target={x:s.position.x+1,y:s.position.y+1};
  assert.deepEqual(routeBetween(s.position,target),[target]);
});

test('march advances time, stops on exact arrival and leaves a durable location',()=>{
  const s=newCampaign(), oldTime=s.hours, target=PLACES.ashford;
  assert(startTravel(s,target,target.name,'ashford').ok);
  assert.equal(s.speed,1);assert.equal(s.location,null);
  let outcome;
  for(let n=0;n<240&&!outcome;n++)outcome=stepCampaign(s,.05);
  assert.equal(outcome.type,'arrival');assert.equal(outcome.id,'ashford');
  assert.equal(s.location,'ashford');assert.equal(s.speed,0);assert.equal(s.journey,null);
  assert(s.hours>oldTime);assert.deepEqual(s.position,{x:target.x,y:target.y});
  assert.equal(deserialize(serialize(s)).location,'ashford');
});

test('markets and recruitment fail safely when inaccessible, full or unaffordable',()=>{
  const s=newCampaign();
  const initial=serialize(s);
  assert.equal(perform(s,'buy-food','ashford').ok,false);assert.equal(serialize(s),initial);
  dock(s,'ashford');
  const oldStock=s.markets.ashford.food, price=foodPrice(s,'ashford')*5;
  assert(perform(s,'buy-food','ashford').ok);
  assert.equal(s.food,41);assert.equal(s.gold,1240-price);assert.equal(s.markets.ashford.food,oldStock-5);
  assert(perform(s,'sell-food','ashford').ok);
  assert.equal(s.food,36);assert(s.gold<1240);assert.equal(s.markets.ashford.food,oldStock);
  const oldTroops=troopTotal(s);
  assert(perform(s,'recruit','ashford').ok);assert.equal(troopTotal(s),oldTroops+3);
  s.troops.militia+=companyLimit(s)-troopTotal(s)-1;
  assert(perform(s,'recruit','ashford').ok);assert.equal(troopTotal(s),companyLimit(s));
  assert.equal(perform(s,'recruit','ashford').ok,false);
  s.gold=0;assert.equal(perform(s,'buy-food','ashford').ok,false);assert.equal(s.food,36);
  s.relations.vale=-30;assert(hostile(s,'ashford'));assert.equal(perform(s,'inn','ashford').ok,false);
});

test('daily supply, wages, recovery and desertion respect nonnegative bounds',()=>{
  const s=newCampaign();s.camp=true;s.health=58;
  const debit=wages(s), meal=rations(s);
  stepCampaign(s,24);
  assert.equal(s.food,36-meal);assert.equal(s.gold,1240-debit);assert.equal(s.health,83);
  assert.equal(woundedTotal(s),0);assert.equal(s.morale,86);
  s.food=0;s.gold=0;s.morale=18;
  stepCampaign(s,24);
  assert.equal(s.food,0);assert.equal(s.gold,0);assert.equal(s.health,83);assert.equal(s.morale,0);
  assert.equal(troopTotal(s),27);assert(s.log.some(e=>/desert/i.test(e.text)));
});

test('roster promotions, ownership, skill cap and diplomacy are validated independently',()=>{
  const s=at('thornwick');
  const before=s.troops.footman;
  assert(perform(s,'train','militia').ok);assert.equal(s.troops.footman,before+1);
  assert.equal(perform(s,'equip','mail').ok,false);
  assert(perform(s,'buy-gear','mail').ok);assert.equal(s.equipped.Armor,'mail');
  assert(perform(s,'equip','gambeson').ok);assert.equal(s.equipped.Armor,'gambeson');
  assert.equal(perform(s,'skill','command').ok,false);
  s.xp=105; const limit=companyLimit(s);assert(perform(s,'skill','command').ok);assert.equal(companyLimit(s),limit+8);
  assert.equal(perform(s,'contract','vale').ok,false);
  s.renown=55;assert(perform(s,'parley','vale').ok);assert(perform(s,'contract','vale').ok);
  assert.equal(s.contract,'vale');assert.equal(perform(s,'contract','north').ok,false);
  assert(perform(s,'release').ok);assert.equal(s.contract,null);assert.equal(s.relations.vale,12);
});

test('commissions resolve only once using delivery or campaign victories',()=>{
  const s=at('westmere');
  assert(perform(s,'accept-job','westmere').ok);assert.equal(s.jobs.westmere.kind,'supply');
  const gold=s.gold;assert(jobReady(s,'westmere'));
  assert(perform(s,'claim-job','westmere').ok);assert.equal(s.food,24);assert.equal(s.gold,gold+155);
  assert(!perform(s,'claim-job','westmere').ok);
  dock(s,'ashford');assert(perform(s,'accept-job','ashford').ok);assert(!jobReady(s,'ashford'));
  s.victories++;assert(perform(s,'claim-job','ashford').ok);assert(s.relations.vale>6);
  s.renown=70;assert(perform(s,'claim-banner').ok);assert(!perform(s,'claim-banner').ok);
});

test('raider defeat, aftermath and respawn reconcile wounded, prisoners and resources',()=>{
  const s=newCampaign(), spec=battleSpec(s,'raid','raiders');
  const payout=settleBattle(s,spec,report());
  assert.equal(payout.gold,224);assert.equal(payout.prisoners,4);assert.equal(payout.wounded,4);assert.equal(payout.lost,1);
  assert.equal(s.wounded.militia,6);assert.equal(s.troops.militia,9);assert.equal(s.health,62);
  assert.equal(s.victories,1);assert.equal(battleSpec(s,'raid','raiders'),null);
  assert(s.parties[0].respawn>s.hours);
  dock(s,'ashford');assert(perform(s,'ransom','ashford').ok);assert.equal(s.prisoners,0);
  s.camp=true;
  for(let i=0;i<3;i++)stepCampaign(s,24);
  assert.equal(s.parties[0].respawn,0);assert(s.parties[0].strength>0);
});

test('siege captures a fortified holding and garrison transfers conserve troop count',()=>{
  const s=at('blackstone');
  assert.equal(battleSpec(s,'siege','blackstone'),null);s.renown=76;
  const spec=battleSpec(s,'siege','blackstone');
  settleBattle(s,spec,report('retreat',3,{}));assert.equal(s.markets.blackstone.owner,'north');
  assert.equal(s.relations.north,-20);
  settleBattle(s,battleSpec(s,'siege','blackstone'),report('victory',30,{}));
  assert.equal(s.markets.blackstone.owner,'player');assert.equal(s.markets.blackstone.garrison,8);
  assert.equal(battleSpec(s,'siege','blackstone'),null);
  const total=troopTotal(s);
  assert(perform(s,'garrison-in','blackstone').ok);assert.equal(troopTotal(s),total-1);
  assert(perform(s,'garrison-out','blackstone').ok);assert.equal(troopTotal(s),total);
});

test('tournament entries have a cooldown and do not mutate army casualties',()=>{
  const s=at('ashford'), before=s.gold;
  const spec=reserveArena(s,'ashford');assert(spec);
  assert.equal(s.gold,before-60);assert.equal(reserveArena(s,'ashford'),null);
  assert.equal(reserveArena(deserialize(serialize(s)),'ashford'),null);
  const payload=settleBattle(s,spec,report('victory',1,{}));
  assert.equal(payload.gold,245);assert.equal(s.health,100);assert.equal(s.renown,51);assert.equal(troopTotal(s),28);
});

test('independent patrol and caravan encounters influence the economy',()=>{
  const s=newCampaign();
  const [raider,,caravan,patrol]=s.parties;
  Object.assign(caravan,{x:raider.x+5,y:raider.y});
  const stock=s.markets.thornwick.food;
  stepCampaign(s,.03);
  assert.equal(caravan.strength,8);assert.equal(s.markets.thornwick.food,stock-5);
  assert.match(s.log[0].text,/cut supplies/);
  raider.nextIncident=0;
  Object.assign(patrol,{x:raider.x+4,y:raider.y});
  stepCampaign(s,.03);
  assert.equal(raider.strength,9);assert.match(s.log[0].text,/scattered/);
});

test('corrupt saves recover into a bounded state and do not resume automation',()=>{
  assert.equal(deserialize('{malformed').gold,1240);
  const s=newCampaign();s.speed=3;s.camp=true;s.settings.sound=false;
  startTravel(s,PLACES.ashford,'Ashford','ashford');
  const restored=deserialize(serialize(s));
  assert.equal(restored.speed,0);assert.equal(restored.journey,null);assert.equal(restored.camp,false);assert.equal(restored.settings.sound,false);
  const bad={version:1,troops:{militia:200,footman:9999,archer:-23},wounded:{militia:500},hours:-30,health:-50,gold:-20,position:{x:-2,y:392},location:'ashford',equipped:{Weapon:'mail'},relations:{vale:500},parties:[{id:'caravan',respawn:90000,strength:0}]};
  const next=deserialize(JSON.stringify(bad));
  assert.equal(troopTotal(next),96);assert.equal(woundedTotal(next),96);assert.equal(ableTotal(next),0);assert.equal(next.health,1);
  assert.equal(next.equipped.Weapon,'blade');assert.equal(next.relations.vale,100);assert.equal(next.gold,0);
  assert.equal(next.location,null);assert(canStand(next.position));assert.equal(next.parties[2].respawn,0);
  for(const k of Object.keys(TROOPS))assert(next.wounded[k]<=next.troops[k]);
});
