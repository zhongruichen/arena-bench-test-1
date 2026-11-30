import { TROOPS } from './data.mjs';
import { angleDelta, clampValue, combatWaypoint, distanceSq, FIELD_LIMIT, heading, inKeep, lineClear, moveActor, onBridge, riverCenter, seedRandom, walkHeight } from './battle-world.mjs';

export const DIRECTIONS = Object.freeze(['up', 'left', 'right', 'down']);
export const ORDERS = Object.freeze(['hold', 'follow', 'charge']);
const profiles = {
  up: { windup: .34, arc: .55, damage: 1.18, reach: 0, stamina: 19 },
  left: { windup: .28, arc: .96, damage: 1, reach: 0, stamina: 14 },
  right: { windup: .28, arc: .96, damage: 1, reach: 0, stamina: 14 },
  down: { windup: .31, arc: .41, damage: .93, reach: .48, stamina: 12 },
};
const opposite = { up: 'up', left: 'right', right: 'left', down: 'down' };
export const guardStops = (guard, incoming) => guard === opposite[incoming];
const troopKeys = Object.keys(TROOPS);
const zeroTroops = () => Object.fromEntries(troopKeys.map(k => [k, 0]));
const bound = (v, a, b) => Math.min(b, Math.max(a, v));
const meleeReach = actor => (actor.player && actor.weapon === 'longblade' ? 2.6 : 2.1) + (actor.mounted ? 1.25 : 0);

function fighter(id, side, type, x, z, random) {
  const data = TROOPS[type];
  return {
    id, side, type, x, z, yaw: side > 0 ? 0 : Math.PI, visualYaw: side > 0 ? 0 : Math.PI,
    maxHp: data.hp, hp: data.hp, damage: data.damage, speed: data.speed, armor: data.armor,
    mounted: type === 'rider', player: false, phase: random() * 6.28, tired: 0, stamina: 100,
    speedNow: 0, vx: 0, vz: 0, cool: random() * .8, guard: null, attack: null, flinch: 0,
    bowShot: null, aim: false, aimPitch: -.155, arrowsLeft: 0,
    deadAge: 0, target: null, think: random() * .18, morale: 60 + random() * 36,
    routed: false, fled: false, healColor: random(), file: 0, rank: 0,
  };
}

class SpatialGrid {
  constructor() { this.cells = new Map(); }
  rebuild(actors) {
    this.cells.clear();
    for (const actor of actors) if (actor.hp > 0 && !actor.fled) {
      const key = Math.floor(actor.x / 6) + Math.floor(actor.z / 6) * 128;
      const cell = this.cells.get(key);
      if (cell) cell.push(actor); else this.cells.set(key, [actor]);
    }
  }
  visit(x, z, range, visit) {
    for (let nz = Math.floor((z - range) / 6); nz <= Math.floor((z + range) / 6); nz++) {
      for (let nx = Math.floor((x - range) / 6); nx <= Math.floor((x + range) / 6); nx++) {
        const cell = this.cells.get(nx + nz * 128);
        if (cell) for (const actor of cell) if (actor.hp > 0 && !actor.fled) visit(actor);
      }
    }
  }
}

/** Fixed-step simulation. Rendering and input never mutate battle outcomes directly. */
export class BattleSimulation {
  constructor(spec) {
    this.spec = spec;
    this.random = seedRandom([...spec.name].reduce((a, c) => Math.imul(a, 33) + c.charCodeAt(0), 439));
    this.time = 0;
    this.order = 'hold';
    this.hold = { x: 0, z: -34, yaw: 0 };
    this.result = null;
    this.events = [];
    this.arrows = [];
    this.grid = new SpatialGrid();
    this.personalKills = 0;
    this.player = Object.assign(fighter(0, 1, 'footman', 0, -32, this.random), {
      player: true, mounted: !['practice','arena'].includes(spec.kind), maxHp: 100, hp: spec.health, speed: 5.7,
      horseSpeed: spec.horse, damage: spec.power, armor: spec.armor, weapon: spec.weapon, cool: 0,
      arrowsLeft: spec.arrows,
    });
    this.actors = [this.player];
    this.allies = [];
    this.enemies = [];
    let uid = 1;
    for (const side of [1, -1]) {
      for (const type of ['footman','militia','archer','rider']) {
        const count = (side > 0 ? spec.allies : spec.enemies)[type];
        const column = type === 'rider' ? 6 : type === 'archer' ? 8 : 10;
        for (let i = 0; i < count; i++) {
          const file = i % column - (Math.min(column, count) - 1) * .5;
          const rank = Math.floor(i / column);
          const lateral = type === 'rider' ? 17 : type === 'militia' ? 2 : type === 'footman' ? -4 : 0;
          const back = type === 'archer' ? 8 : type === 'militia' ? 3.6 : type === 'rider' ? 4 : 0;
          const forward = side > 0 ? -30 : ['practice','arena'].includes(spec.kind) ? -12 : spec.kind === 'siege' ? 39 : 29;
          const actor = fighter(uid++, side, type, lateral + file * 2.35, forward - side * (back + rank * 2.5), this.random);
          actor.file = lateral + file * 2.38;
          actor.rank = back + rank * 2.55;
          if (actor.mounted) actor.file = lateral + file * 2.85;
          if (side < 0 && spec.kind === 'practice') { actor.hp = actor.maxHp = 86; actor.damage = 16; }
          if (side < 0 && spec.kind === 'arena') { actor.hp = actor.maxHp = 109; actor.damage = 24; }
          if (side > 0) { actor.morale = Math.min(100, actor.morale * .62 + spec.morale * .38); this.allies.push(actor); }
          else this.enemies.push(actor);
          this.actors.push(actor);
        }
      }
    }
    this.counts = { ally: this.allies.length, enemy: this.enemies.length };
    this.grid.rebuild(this.actors);
  }

  announce(type, text, data) {
    this.events.push({ type, text, data });
    if (this.events.length > 32) this.events.shift();
  }
  drainEvents() { return this.events.splice(0); }

  command(order) {
    if (!ORDERS.includes(order) || this.result) return;
    this.order = order;
    if (order === 'hold') this.hold = { x: this.player.x, z: this.player.z, yaw: this.player.yaw };
    this.announce('horn', order === 'hold' ? 'Hold the line!' : order === 'follow' ? 'Rally to the banner!' : 'Company, charge!');
  }

  mount() {
    const p = this.player;
    if (this.result || p.attack || p.bowShot || p.cool > 0 || this.spec.kind === 'arena') return;
    p.mounted = !p.mounted;
    p.cool = .35;
    this.announce('steps', p.mounted ? 'Mounted' : 'Dismounted');
  }

  beginAttack(actor, direction) {
    if (!DIRECTIONS.includes(direction) || actor.attack || actor.bowShot || actor.cool > 0 || actor.hp <= 0 || actor.fled || actor.guard || this.result) return false;
    if(actor.player && actor.weapon==='longbow') {
      if(actor.arrowsLeft<=0)return false;
      if(actor.stamina<12) { if(actor.tired<=0)this.announce('tired','Catch your breath');actor.tired=.45;return false; }
      actor.stamina-=12;actor.bowShot={elapsed:0,delay:.55};
      return true;
    }
    const profile = profiles[direction];
    if (actor.player && actor.stamina < profile.stamina) {
      if (actor.tired <= 0) this.announce('tired', 'Catch your breath');
      actor.tired = .45;
      return false;
    }
    if (actor.player) actor.stamina -= profile.stamina;
    const delay = profile.windup * (actor.player ? 1 : 1.14);
    actor.attack = { direction, elapsed: 0, delay, duration: delay + .29, resolved: false };
    if (actor.player) this.announce('swing', '');
    return true;
  }

  setPlayerInput(input, dt) {
    const p = this.player;
    p.yaw += input.turn || 0;
    const guard = DIRECTIONS.includes(input.guardDirection) ? input.guardDirection : 'up';
    const ranged=p.weapon==='longbow';
    p.aim=ranged&&Boolean(input.guard);
    if(Number.isFinite(input.aimPitch))p.aimPitch=bound(input.aimPitch,-.65,.27);
    p.guard = !ranged && input.guard && !p.attack && p.stamina >= 1 ? guard : null;
    if (input.attack) this.beginAttack(p, DIRECTIONS.includes(input.direction) ? input.direction : 'right');
    let forward = bound(input.forward || 0, -1, 1), strafe = bound(input.strafe || 0, -1, 1);
    const n = Math.max(1, Math.hypot(forward, strafe));
    forward /= n; strafe /= n;
    const length = Math.hypot(forward, strafe);
    const effort = length > .6 && input.sprint && p.stamina > 7 && !p.guard && !p.aim && !p.bowShot;
    const speed = (p.mounted ? p.horseSpeed : p.speed) * (p.guard || p.aim ? .54 : 1) * (p.attack || p.bowShot ? .84 : 1) * (effort ? 1.27 : 1) * (forward < -.1 ? .71 : 1);
    const facingX = Math.sin(p.yaw), facingZ = Math.cos(p.yaw);
    this.move(p, (facingX * forward + facingZ * strafe) * speed, (facingZ * forward - facingX * strafe) * speed, dt);
    const recovery = p.attack || p.guard ? 2.5 : 18;
    p.stamina = bound(p.stamina + (effort ? -11 : recovery) * dt, 0, 100);
  }

  nearestEnemy(actor) {
    const army = actor.side > 0 ? this.enemies : this.allies;
    let best = null, dist = Infinity;
    const consider = foe => {
      if (foe.hp <= 0 || foe.fled) return;
      const d = distanceSq(actor, foe) * (foe.routed ? 1.6 : 1) * (foe.player ? .9 : 1);
      if (d < dist) { best = foe; dist = d; }
    };
    for (const foe of army) consider(foe);
    if (actor.side < 0) consider(this.player);
    return best;
  }

  formationSlot(a) {
    const anchor = this.order === 'follow' ? this.player : this.hold;
    const f = Math.sin(anchor.yaw), g = Math.cos(anchor.yaw);
    return { x: anchor.x + a.file * g - (a.rank + 3) * f, z: anchor.z - a.file * f - (a.rank + 3) * g };
  }

  ai(a, dt) {
    if (a.routed) {
      const direction = a.side > 0 ? -1 : 1;
      const destination = { x: a.x + Math.sin(a.phase) * 6, z: direction * FIELD_LIMIT };
      const route = combatWaypoint(a, destination, this.spec.kind);
      const angle = heading(a, route);
      a.yaw = angle;
      this.move(a, Math.sin(angle) * a.speed * 1.1, Math.cos(angle) * a.speed * 1.1, dt);
      if (Math.abs(a.z - destination.z) < 2 || this.time - a.routTime > 16) a.fled = true;
      return;
    }
    a.think -= dt;
    if (a.think <= 0 || !a.target || a.target.hp <= 0 || a.target.fled) {
      a.target = this.nearestEnemy(a);
      a.think = .22 + this.random() * .34;
    }
    const target = a.target;
    const d = target ? Math.sqrt(distanceSq(a, target)) : Infinity;
    const bow = a.type === 'archer';
    const melee = meleeReach(a);
    const sight = target && d < (bow ? 45 : melee + 1) && lineClear(a, target, this.spec.kind);
    const hold = a.side > 0 && this.order !== 'charge';
    const slot = hold ? this.formationSlot(a) : null;
    let goal = slot ?? target;
    if (target && (!hold || d < (bow ? 15 : 7))) goal = target;
    if (target && sight && (d < melee + .2 || (bow && d < 43 && d > 4.3))) {
      a.yaw = heading(a, target);
      if (target.attack && a.type === 'footman' && d < melee + .8 && !a.attack && a.cool > .03 && this.time % 2.3 < 1.4) a.guard = opposite[target.attack.direction];
      else a.guard = null;
      if (a.cool <= 0 && !a.attack && !a.bowShot) {
        if (bow && d > 4.3) a.bowShot={elapsed:0,delay:.48+this.random()*.22,target};
        else this.beginAttack(a, DIRECTIONS[Math.floor(this.random() * DIRECTIONS.length)]);
      }
    } else a.guard = null;
    if (!goal) return;
    goal = combatWaypoint(a, goal, this.spec.kind);
    const goalDist = Math.sqrt(distanceSq(a, goal));
    const angle = heading(a, goal);
    const archerSet = bow && goal === target && sight && d > 5 && d < 42;
    let speed = goalDist < (goal === target ? melee * .75 : .55) || archerSet ? 0 : a.speed;
    if (slot === goal && this.order === 'follow' && goalDist > 8) speed *= a.mounted ? 1.34 : 1.12;
    if (speed > .01 && !a.attack && !(target && sight && d < melee + .2)) a.yaw = angle;
    if (a.attack) speed *= .44;
    if (a.guard) speed *= .42;
    const sideStep = bow && target && sight && d < 3.2 && !a.attack ? -.5 : 1;
    const flank = !hold && goal === target && d > melee + .2 && d < 18 && !bow ? Math.sin(a.phase) * .22 : 0;
    this.move(a, Math.sin(angle + flank) * speed * sideStep, Math.cos(angle + flank) * speed * sideStep, dt);
  }

  move(a, vx, vz, dt) {
    const oldX = a.x, oldZ = a.z;
    // Local space avoidance prevents the front ranks from collapsing into a single point.
    let pushX = 0, pushZ = 0;
    this.grid.visit(a.x, a.z, 2.1, other => {
      if (other === a) return;
      const dx = a.x - other.x, dz = a.z - other.z;
      const r = (a.mounted || other.mounted ? 1.4 : .94) + (other.side !== a.side ? .35 : 0);
      const sq = dx * dx + dz * dz;
      if (sq >= r * r) return;
      if (sq < .0001) { pushX += Math.cos(a.id); pushZ += Math.sin(a.id); return; }
      const d = Math.sqrt(sq), inverse = (r - d) * (other.side === a.side ? 5.8 : 7.6) / d;
      pushX += dx * inverse; pushZ += dz * inverse;
    });
    const river = this.spec.kind === 'raid' && Math.abs(a.x - riverCenter(a.z)) < 5.7 && !onBridge(a.x,a.z) ? .61 : 1;
    moveActor(a, (vx * river + bound(pushX, -4, 4)) * dt, (vz * river + bound(pushZ, -4, 4)) * dt, this.spec.kind);
    a.vx = (a.x - oldX) / dt; a.vz = (a.z - oldZ) / dt;
    a.speedNow = Math.hypot(a.vx, a.vz);
    a.phase += a.speedNow * dt * (a.mounted ? 1.35 : 2.75);
    a.visualYaw += angleDelta(a.yaw, a.visualYaw) * Math.min(1, dt * 18);
  }

  advanceBow(actor,dt) {
    const shot=actor.bowShot;
    if(!shot)return;
    shot.elapsed+=dt;
    if(shot.elapsed<shot.delay)return;
    actor.bowShot=null;
    if(!actor.player) {
      const target=shot.target;
      const distance=Math.sqrt(distanceSq(actor,target));
      if(target.hp>0&&!target.fled&&distance>4.3&&distance<45&&lineClear(actor,target,this.spec.kind))this.looseArrow(actor,target,distance);
      else actor.cool=.3;
      return;
    }
    // Converge near the shoulder camera's aim point, compensating for drop at medium range.
    const spread=actor.aim?.013:.049+Math.min(.033,actor.speedNow*.004);
    const theta=actor.yaw+.028+(this.random()-.5)*spread;
    const pitch=actor.aimPitch+(actor.mounted?.16:.14)+(this.random()-.5)*spread;
    const v=40*Math.cos(pitch), h=actor.mounted?2.71:1.72;
    this.arrows.push({x:actor.x+.36*Math.sin(theta),y:walkHeight(actor.x,actor.z,this.spec.kind)+h,z:actor.z+.36*Math.cos(theta),
      vx:Math.sin(theta)*v,vy:40*Math.sin(pitch),vz:Math.cos(theta)*v,age:0,side:actor.side,source:actor,damage:actor.damage,life:3.5});
    actor.cool=.61;
    this.announce('arrow','');
    if(--actor.arrowsLeft===0){actor.weapon='blade';actor.damage=this.spec.backupPower;actor.aim=false;this.announce('steps','Quiver empty · backup sword drawn');}
  }

  looseArrow(a, target, distance) {
    a.cool = 1.8 + this.random() * .72;
    const t = distance / 31;
    const lead = { x: target.x + target.vx * t * .55, z: target.z + target.vz * t * .55 };
    const theta = heading(a, lead) + (this.random() - .5) * .073;
    const y = walkHeight(a.x, a.z, this.spec.kind) + 1.75;
    const hitY = walkHeight(target.x, target.z, this.spec.kind) + (target.mounted ? 1.98 : 1.2);
    this.arrows.push({ x: a.x, y, z: a.z, vx: Math.sin(theta) * 31, vz: Math.cos(theta) * 31,
      vy: (hitY - y) / Math.max(.1, t) + 6.7 * t, age: 0, side: a.side, source: a, damage: a.damage + 5, life: 3 });
    if (distanceSq(a, this.player) < 155 && this.random() < .33) this.announce('arrow', '');
  }

  updateArrows(dt) {
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const p = this.arrows[i];
      const oldX = p.x, oldZ = p.z;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy -= 13.4 * dt; p.age += dt;
      let hit = null;
      if (p.age < p.life && p.y > walkHeight(p.x,p.z,this.spec.kind) + .04 && lineClear({ x: oldX, z: oldZ }, p, this.spec.kind)) {
        this.grid.visit(p.x, p.z, 1.3, a => {
          const dy = p.y - walkHeight(a.x, a.z, this.spec.kind);
          if (a.side !== p.side && dy > .55 && dy < (a.mounted ? 2.95 : 2.02) && distanceSq(a,p) < (a.mounted ? .79 : .48)) hit = a;
        });
        if (!hit) continue;
        const frontal = Math.abs(angleDelta(heading(hit,p.source), hit.yaw)) < 1.13;
        if (frontal && (hit.guard === 'up' || (!hit.player && hit.type === 'footman' && this.random() < .5))) {
          if (hit.player) { hit.stamina = Math.max(0, hit.stamina - 8); this.announce('block', 'Arrow caught by your guard'); }
        } else this.hurt(hit, p.source, p.damage, 'arrow');
      }
      this.arrows.splice(i, 1);
    }
  }

  impact(a, attack) {
    const style = profiles[attack.direction];
    const reach = meleeReach(a) + style.reach;
    let victim = null, best = Infinity;
    this.grid.visit(a.x, a.z, reach + .45, other => {
      if (a.side === other.side || other.fled) return;
      const d = Math.sqrt(distanceSq(a, other));
      const aim = Math.abs(angleDelta(heading(a, other), a.yaw));
      if (d > reach + (other.mounted ? .44 : .2) || aim > style.arc || !lineClear(a,other,this.spec.kind)) return;
      const score = d + aim * .58;
      if (score < best) { victim = other; best = score; }
    });
    if (!victim) { if (a.player) this.announce('miss', 'Out of reach'); return; }
    const frontal = Math.abs(angleDelta(heading(victim, a), victim.yaw)) < 1.3;
    if (frontal && victim.guard && guardStops(victim.guard, attack.direction)) {
      if (victim.player) { victim.stamina = Math.max(0, victim.stamina - 9); this.announce('block', 'Parried · counter now'); }
      else if (a.player) this.announce('block', 'Strike parried');
      a.cool = Math.max(a.cool, .26);
      if (a.weapon === 'axe') this.hurt(victim, a, 11, 'melee');
      return;
    }
    const momentum = a.mounted ? Math.min(14, a.speedNow * 1.14) : 0;
    this.hurt(victim, a, a.damage * style.damage + momentum, 'melee');
  }

  hurt(target, source, raw, type) {
    if (target.hp <= 0) return;
    const damage = Math.max(3, Math.round(raw - target.armor));
    target.hp = Math.max(0, target.hp - damage);
    target.flinch = .32;
    target.morale -= damage * .23;
    if (target.player) this.announce('hurt', `${type === 'arrow' ? 'Arrow hit' : 'Wounded'} · −${damage} health`);
    if (source.player) this.announce('hit', target.hp <= 0 ? 'Opponent down' : `Hit · ${damage} damage`);
    if (target.hp <= 0) {
      target.guard = null;
      target.attack = null;
      if (source.player) this.personalKills++;
      this.grid.visit(target.x, target.z, 10, ally => { if (ally.side === target.side) ally.morale -= 4; });
    }
  }

  tick(dt, input = {}) {
    if (!(dt > 0) || this.result) return this.result;
    dt = Math.min(dt, .05);
    this.time += dt;
    this.grid.rebuild(this.actors);
    this.setPlayerInput(input, dt);
    for (const a of this.actors) {
      if (a.hp <= 0) { a.deadAge += dt; continue; }
      if (a.fled) continue;
      a.cool = Math.max(0, a.cool - dt);
      a.flinch = Math.max(0, a.flinch - dt);
      a.tired = Math.max(0, a.tired - dt);
      if (!a.player) {
        const army = a.side > 0 ? this.allies : this.enemies;
        if (!a.routed && a.morale < (this.spec.kind === 'practice' ? 0 : 24) && army.length > 3 && a.hp < a.maxHp * .73) {
          a.routed = true; a.routTime = this.time; a.attack = null; a.bowShot = null; a.guard = null;
        }
        this.ai(a, dt);
      }
      if(a.bowShot)this.advanceBow(a,dt);
      if (a.attack) {
        a.attack.elapsed += dt;
        if (!a.attack.resolved && a.attack.elapsed >= a.attack.delay) {
          a.attack.resolved = true;
          this.impact(a, a.attack);
        }
        if (a.attack.elapsed >= a.attack.duration) {
          a.attack = null;
          a.cool = Math.max(a.cool, a.player ? .12 : .27 + this.random() * .5);
        }
      }
    }
    this.updateArrows(dt);
    this.counts = {
      ally: this.allies.filter(a => a.hp > 0 && !a.fled).length,
      enemy: this.enemies.filter(a => a.hp > 0 && !a.fled).length,
    };
    if (!this.player.hp) return this.finish('defeat');
    if (!this.counts.enemy) return this.finish('victory');
    return null;
  }

  finish(outcome = 'retreat') {
    if (this.result) return this.result;
    const allyLosses = zeroTroops();
    for (const a of this.allies) if (a.hp <= 0) allyLosses[a.type]++;
    this.result = {
      outcome, allyLosses, enemyDown: this.enemies.filter(a => a.hp <= 0 || a.fled).length,
      personalKills: this.personalKills, health: this.player.hp, elapsed: this.time,
    };
    return this.result;
  }
}
