import { FACTIONS, GEAR, MONTHS, PLACES, SKILLS, TROOPS } from './data.mjs';
import { advanceAlong, canStand, distance, routeBetween } from './routes.mjs';

const troopKeys = Object.keys(TROOPS);
const gearKeys = Object.keys(GEAR);
const factionKeys = ['vale', 'north', 'south'];
const placeKeys = Object.keys(PLACES);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const whole = (v, fallback, lo = 0, hi = 999999) => clamp(Number.isInteger(v) ? v : fallback, lo, hi);
const point = (x, y) => ({ x, y });
const copyPoint = p => point(p.x, p.y);
const startPoint = point(497, 409);
const startHour = (3 * 30 + 21) * 24 + 6;
const patrolLoops = {
  raiders: [point(675, 387), point(728, 445), point(666, 477), point(573, 421)],
  second: [point(331, 547), point(396, 507), point(479, 598), point(376, 574)],
  caravan: ['ashford', 'thornwick', 'stonecross', 'ravenwatch', 'blackstone'],
  patrol: ['blackstone', 'highgate', 'ravenwatch', 'oakhaven'],
};

export const troopTotal = s => troopKeys.reduce((n, id) => n + s.troops[id], 0);
export const woundedTotal = s => troopKeys.reduce((n, id) => n + s.wounded[id], 0);
export const ableTotal = s => troopTotal(s) - woundedTotal(s);
export const companyLimit = s => Math.min(96, 36 + Math.floor(s.renown / 12) + s.skills.command * 8);
export const level = s => 1 + Math.floor(s.xp / 100);
export const wages = s => Math.max(0, troopKeys.reduce((n, id) => n + TROOPS[id].wage * s.troops[id], 0) - s.skills.stewardship * 3);
export const rations = s => Math.ceil((troopTotal(s) + 1) / 7);
export const tier = s => s.renown >= 120 ? 'Banner Lord' : s.renown >= 70 ? 'Veteran Company' : 'Free Company';
export const factionName = id => id === 'player' ? 'The Iron Company' : FACTIONS[id]?.name ?? 'Independent';
export const ownerOf = (s, id) => s.markets[id]?.owner ?? PLACES[id]?.faction;
export const nearPlace = (s, id) => Boolean(PLACES[id] && distance(s.position, PLACES[id]) < 13);
export const goldText = n => n.toLocaleString('en-US');

function parties() {
  return [
    { id: 'raiders', name: 'Ryven Raiders', kind: 'raider', faction: 'raiders', strength: 14, x: 675, y: 387, leg: 1, respawn: 0, route: [] },
    { id: 'second', name: 'Bramble Deserters', kind: 'raider', faction: 'raiders', strength: 24, x: 331, y: 547, leg: 1, respawn: 0, route: [] },
    { id: 'caravan', name: 'Alder Caravan', kind: 'caravan', faction: 'vale', strength: 11, x: 374, y: 473, leg: 1, respawn: 0, route: [] },
    { id: 'patrol', name: 'Calder Patrol', kind: 'patrol', faction: 'north', strength: 27, x: 758, y: 278, leg: 1, respawn: 0, route: [] },
  ];
}

function makeMarkets() {
  return Object.fromEntries(placeKeys.map((id, i) => [id, {
    food: PLACES[id].stock, recruits: 5 + (i % 3), prosperity: 58 + i * 3,
    owner: PLACES[id].faction, garrison: PLACES[id].kind === 'castle' ? 34 + (i % 4) * 6 : PLACES[id].kind === 'town' ? 40 : 12,
    lastArena: -2,
  }]));
}

export function newCampaign() {
  return {
    version: 1, gold: 1240, food: 36, morale: 82, health: 100, renown: 42, xp: 0,
    hours: startHour, position: copyPoint(startPoint), location: null, speed: 0, journey: null,
    camp: false, selection: null, troops: { militia: 10, footman: 8, archer: 6, rider: 4 },
    wounded: { militia: 2, footman: 0, archer: 0, rider: 0 },
    inventory: ['blade', 'gambeson', 'courser'], equipped: { Weapon: 'blade', Armor: 'gambeson', Mount: 'courser' },
    skills: { arms: 0, command: 0, stewardship: 0 }, relations: { vale: 6, north: 0, south: -4 },
    contract: null, jobs: {}, markets: makeMarkets(), parties: parties(), prisoners: 0, victories: 0, bannerClaimed: false,
    encounterCooldown: 0, settings: { sound: true, reducedMotion: false },
    log: [{ at: startHour, text: 'The Iron Company made camp at the Ryven Crossing.' }],
  };
}

export const diary = (s, text) => { s.log.unshift({ at: s.hours, text }); s.log.length = Math.min(s.log.length, 30); };

export function calendar(hours) {
  const completeDays = Math.floor(hours / 24);
  const month = (Math.floor(completeDays / 30) % 12 + 12) % 12;
  const day = completeDays % 30 + 1;
  const hour = (hours % 24 + 24) % 24;
  const seasons = ['Winter', 'Spring', 'Summer', 'Autumn'];
  const season = seasons[Math.floor(((month + 1) % 12) / 3)];
  const time = hour < 5 || hour >= 21 ? 'Night' : hour < 8 ? 'Dawn' : hour < 12 ? 'Morning' : hour < 18 ? 'Daylight' : 'Dusk';
  return { date: `${day} ${MONTHS[month]}, ${1274 + Math.floor(completeDays / 360)}`, time, season, day: completeDays };
}

/** Only durable data is loaded. No pending battle, modal or automation resumes unexpectedly. */
export function deserialize(raw) {
  const s = newCampaign();
  try {
    const data = JSON.parse(raw);
    if (!data || data.version !== 1) return s;
    for (const key of ['gold', 'food', 'renown', 'xp', 'prisoners', 'victories']) s[key] = whole(data[key], s[key]);
    s.morale = whole(data.morale, s.morale, 0, 100);
    s.health = whole(data.health, s.health, 1, 100);
    if (Number.isFinite(data.hours)) s.hours = clamp(data.hours, startHour, startHour + 72000);
    if (canStand(data.position ?? {})) s.position = copyPoint(data.position);
    s.location = PLACES[data.location] && nearPlace(s, data.location) ? data.location : null;
    for (const id of troopKeys) {
      s.troops[id] = whole(data.troops?.[id], s.troops[id], 0, 96 - troopKeys.slice(0, troopKeys.indexOf(id)).reduce((n, k) => n + s.troops[k], 0));
      s.wounded[id] = whole(data.wounded?.[id], s.wounded[id], 0, s.troops[id]);
    }
    for (const id in SKILLS) s.skills[id] = whole(data.skills?.[id], 0, 0, 5);
    for (const id of factionKeys) s.relations[id] = whole(data.relations?.[id], s.relations[id], -100, 100);
    if (factionKeys.includes(data.contract)) s.contract = data.contract;
    s.bannerClaimed = data.bannerClaimed === true;
    for (const id of placeKeys) {
      const old = data.markets?.[id];
      if (!old || typeof old !== 'object') continue;
      const market = s.markets[id];
      market.food = whole(old.food, market.food, 0, 80);
      market.recruits = whole(old.recruits, market.recruits, 0, 16);
      market.prosperity = whole(old.prosperity, market.prosperity, 15, 100);
      market.garrison = whole(old.garrison, market.garrison, 0, 150);
      market.lastArena = whole(old.lastArena, -2, -2, Math.floor(s.hours / 24));
      if ([PLACES[id].faction, 'player'].includes(old.owner)) market.owner = old.owner;
      const job = data.jobs?.[id];
      if (job && ['supply', 'outlaw'].includes(job.kind)) s.jobs[id] = { kind: job.kind, start: whole(job.start, 0), reward: whole(job.reward, 0, 0, 500), claimed: job.claimed === true };
    }
    if (Array.isArray(data.inventory)) s.inventory = [...new Set([...s.inventory, ...gearKeys.filter(id => data.inventory.includes(id))])];
    for (const slot of Object.keys(s.equipped)) {
      const id = data.equipped?.[slot];
      if (s.inventory.includes(id) && GEAR[id].slot === slot) s.equipped[slot] = id;
    }
    if (Array.isArray(data.parties)) for (const party of s.parties) {
      const old = data.parties.find(p => p?.id === party.id);
      if (!old) continue;
      if (canStand(old)) Object.assign(party, copyPoint(old));
      party.leg = whole(old.leg, party.leg, 0, patrolLoops[party.id].length - 1);
      party.strength = whole(old.strength, party.strength, 1, 96);
      if (Number.isFinite(old.respawn) && party.kind === 'raider') party.respawn = clamp(old.respawn, 0, s.hours + 144);
      if (Number.isFinite(old.nextIncident)) party.nextIncident = clamp(old.nextIncident, 0, s.hours + 24);
    }
    s.encounterCooldown = Number.isFinite(data.encounterCooldown) ? clamp(data.encounterCooldown, 0, s.hours + 12) : 0;
    for (const key of ['sound', 'reducedMotion']) if (typeof data.settings?.[key] === 'boolean') s.settings[key] = data.settings[key];
    if (Array.isArray(data.log)) s.log = data.log.filter(e => Number.isFinite(e?.at) && typeof e.text === 'string').slice(0, 30).map(e => ({ at: clamp(e.at, startHour, s.hours), text: e.text.slice(0, 220) }));
    return s;
  } catch { return newCampaign(); }
}

export const serialize = s => JSON.stringify({ ...s, journey: null, speed: 0, selection: null, camp: false, parties: s.parties.map(({ route, ...party }) => party) });
export const visibleParties = s => s.parties.filter(p => !p.respawn);
export const closestRaider = s => visibleParties(s).filter(p => p.kind === 'raider').sort((a, b) => distance(a, s.position) - distance(b, s.position))[0];
export const nearBattle = (s, p) => !!p && !p.respawn && p.kind === 'raider' && distance(s.position, p) <= 185;

export function startTravel(s, target, label = 'Waypoint', context = null) {
  const route = routeBetween(s.position, target);
  if (!route) return { ok: false, message: 'No land route reaches that point.' };
  s.journey = { route, target: copyPoint(target), label, context };
  s.camp = false;
  s.location = null;
  if (!s.speed) s.speed = 1;
  return { ok: true, message: `Marching to ${label}.` };
}

export function halt(s) {
  s.speed = 0;
  s.camp = false;
  s.journey = null;
}

function nextLeg(s, group) {
  const loop = patrolLoops[group.id];
  const dest = loop[group.leg];
  group.route = routeBetween(group, PLACES[dest] ?? dest) ?? [];
}

function moveParties(s, hours) {
  for (const group of s.parties) {
    if (group.respawn) {
      if (s.hours < group.respawn) continue;
      const first = patrolLoops[group.id][0];
      Object.assign(group, copyPoint(PLACES[first] ?? first));
      group.respawn = 0;
      group.leg = 1;
      group.route = [];
      group.strength = Math.min(52, 10 + Math.floor(s.renown / 8) + (group.id === 'second' ? 8 : 0));
    }
    if (!group.route.length) nextLeg(s, group);
    if (!advanceAlong(group, group.route, hours * (group.kind === 'caravan' ? 17 : group.kind === 'patrol' ? 14 : 11))) continue;
    if (group.kind === 'caravan') {
      const market = s.markets[patrolLoops[group.id][group.leg]];
      market.food = Math.min(80, market.food + Math.max(2, Math.floor(group.strength * .65)));
      market.prosperity = Math.min(100, market.prosperity + 1);
      group.strength = Math.min(13, group.strength + 1);
    }
    group.leg = (group.leg + 1) % patrolLoops[group.id].length;
  }
}

// Encounters continue without the player: a disrupted caravan brings fewer goods,
// while the Calder patrol can disperse a weaker band before it reaches the roads.
function frontierIncidents(s) {
  const caravan=s.parties.find(p=>p.kind==='caravan');
  const patrol=s.parties.find(p=>p.kind==='patrol');
  for(const p of s.parties) {
    if(p.kind!=='raider'||p.respawn||(p.nextIncident??0)>s.hours)continue;
    if(distance(p,patrol)<24 && patrol.strength>p.strength) {
      p.nextIncident=s.hours+14;
      p.strength=Math.max(1,p.strength-5);
      p.leg=(p.leg+1)%patrolLoops[p.id].length;
      p.route=[];
      if(p.strength<7)p.respawn=s.hours+36;
      diary(s,`${patrol.name} scattered ${p.name}.`);
    } else if(distance(p,caravan)<19 && p.strength>=caravan.strength && (caravan.nextIncident??0)<=s.hours) {
      const next=patrolLoops.caravan[caravan.leg];
      const market=s.markets[next];
      caravan.nextIncident=p.nextIncident=s.hours+20;
      caravan.strength=Math.max(4,caravan.strength-3);
      market.food=Math.max(0,market.food-5);
      market.prosperity=Math.max(15,market.prosperity-2);
      diary(s,`${p.name} cut supplies to ${PLACES[next].name} by raiding the ${caravan.name}.`);
    }
  }
}

function heal(s, amount) {
  for (const id of troopKeys) {
    const n = Math.min(s.wounded[id], amount);
    s.wounded[id] -= n;
    amount -= n;
  }
}

function dailyTick(s) {
  const food = rations(s), salary = wages(s);
  const fed = s.food >= food, paid = s.gold >= salary;
  s.food = Math.max(0, s.food - food);
  s.gold = Math.max(0, s.gold - salary) + (s.contract ? Math.ceil(troopTotal(s) / 2) : 0);
  s.morale = clamp(s.morale + (fed ? (s.camp || s.location ? 4 : 1) : -12) + (paid ? 0 : -9), 0, 100);
  if (fed) {
    s.health = Math.min(100, s.health + (s.camp || s.location ? 25 : 9));
    heal(s, s.camp || s.location ? 4 : 2);
  }
  if (s.morale < 18 && troopTotal(s) > 0) {
    const id = troopKeys.find(k => s.troops[k] > 0);
    s.troops[id]--;
    s.wounded[id] = Math.min(s.wounded[id], s.troops[id]);
    diary(s, 'Low morale drove a soldier to desert.');
  }
  for (const [id, market] of Object.entries(s.markets)) {
    market.food = Math.min(80, market.food + (PLACES[id].kind === 'village' ? 10 : 6));
    market.recruits = Math.min(16, market.recruits + 2);
    if (market.food > 23) market.prosperity = Math.min(100, market.prosperity + 1);
    if (market.owner === 'player') s.gold += Math.max(4, Math.floor(market.prosperity / 4) - Math.ceil(market.garrison / 3));
    else if (market.garrison < 40) market.garrison++;
  }
  if (!fed) diary(s, 'The company is short on rations. Morale fell.');
  if (!paid) diary(s, 'The company could not pay its full wages.');
  return !fed ? 'Rations are low. Resupply at a settlement.' : !paid ? 'Wages went unpaid. Morale fell.' : null;
}

/** Advance the campaign clock and resolve arrival, daily upkeep and hostile contact. */
export function stepCampaign(s, hours) {
  if (!(hours > 0) || !Number.isFinite(hours)) return null;
  hours = Math.min(24, hours);
  const previousDay = Math.floor(s.hours / 24);
  s.hours += hours;
  let upkeep = null;
  for (let day = previousDay; day < Math.floor(s.hours / 24); day++) upkeep = dailyTick(s);
  moveParties(s, hours);
  frontierIncidents(s);
  if (s.journey) {
    const j = s.journey;
    const pace = (60 + s.troops.rider * .6) * (.76 + s.morale / 320) * (s.food ? 1 : .72);
    if (advanceAlong(s.position, j.route, hours * pace)) {
      halt(s);
      s.selection = j.context;
      if (PLACES[j.context]) {
        s.location = j.context;
        diary(s, `Arrived at ${PLACES[j.context].name}.`);
        return { type: 'arrival', message: `Arrived at ${PLACES[j.context].name}.`, id: j.context };
      }
      if (s.parties.some(p => p.id === j.context)) return { type: 'arrival', message: `Reached ${j.label}.`, id: j.context };
      return { type: 'waypoint', message: 'Waypoint reached.' };
    }
  }
  if (!s.location && !s.camp && s.hours >= s.encounterCooldown) {
    const p = closestRaider(s);
    if (p && distance(s.position, p) < 22) { halt(s); s.selection = p.id; s.encounterCooldown = s.hours + 6; return { type: 'contact', id: p.id, message: `${p.name} block the road!` }; }
  }
  return upkeep ? { type: 'upkeep', message: upkeep } : null;
}

const reply = (ok, message) => ({ ok, message });
const insufficient = () => reply(false, 'Not enough denars.');
export const foodPrice = (s, id) => {
  const market = s.markets[id];
  const relation = s.relations[market.owner] ?? 0;
  return clamp(11 + Math.floor((34 - market.food) / 7) - Math.floor(relation / 16) - s.skills.stewardship - (PLACES[id].kind === 'village' ? 2 : 0), 3, 26);
};
export const recruitPrice = (s, id) => Math.max(9, TROOPS[PLACES[id].recruits].cost - s.skills.stewardship * 2 - Math.floor((s.relations[ownerOf(s, id)] ?? 0) / 8));
export const unspent = s => Math.max(0, level(s) - 1 - Object.values(s.skills).reduce((a, b) => a + b, 0));
export const hostile = (s, id) => (s.relations[ownerOf(s, id)] ?? 0) < -25;
export const questProgress = s => Math.min(70, s.renown);
export const jobReady = (s, id) => {
  const job = s.jobs[id];
  return !!job && !job.claimed && (job.kind === 'supply' ? s.food >= 12 : s.victories > job.start);
};
export const jobKind = id => PLACES[id]?.kind === 'village' ? 'supply' : 'outlaw';

/** Domain-level validation is independent of disabled buttons and never partially commits an action. */
export function perform(s, action, id, arg) {
  const place = Object.hasOwn(PLACES, id) ? PLACES[id] : null;
  const here = place && nearPlace(s, id);
  const market = here ? s.markets[id] : null;
  const gear = Object.hasOwn(GEAR, id) ? GEAR[id] : null;
  const troop = Object.hasOwn(TROOPS, id) ? TROOPS[id] : null;
  const faction = factionKeys.includes(id);
  if (['buy-food','sell-food','recruit','inn','accept-job','claim-job','ransom','garrison-in','garrison-out'].includes(action) && !here) return reply(false, 'Travel there before taking this action.');
  if (market && hostile(s, id)) return reply(false, 'The gates are closed to your company.');
  switch (action) {
    case 'buy-food': {
      const qty = arg === '1' ? 1 : 5, price = foodPrice(s, id) * qty;
      if (market.food < qty) return reply(false, 'The market is short on provisions.');
      if (s.gold < price) return insufficient();
      s.gold -= price; s.food += qty; market.food -= qty;
      return reply(true, `Bought ${qty} rations for ${price} denars.`);
    }
    case 'sell-food': {
      const qty = 5, price = Math.max(1, foodPrice(s, id) - 3) * qty;
      if (s.food < qty || market.food > 80 - qty) return reply(false, 'This trade cannot be made right now.');
      s.food -= qty; s.gold += price; market.food += qty;
      return reply(true, `Sold ${qty} rations for ${price} denars.`);
    }
    case 'recruit': {
      const k = place.recruits, qty = Math.min(3, market.recruits, companyLimit(s) - troopTotal(s)), price = recruitPrice(s, id) * qty;
      if (qty < 1) return reply(false, 'There are no free company slots or available recruits.');
      if (s.gold < price) return insufficient();
      s.troops[k] += qty; s.gold -= price; market.recruits -= qty;
      diary(s, `Recruited ${qty} ${TROOPS[k].name.toLowerCase()} at ${place.name}.`);
      return reply(true, `${qty} joined the company.`);
    }
    case 'inn':
      if (s.gold < 28) return insufficient();
      s.gold -= 28; s.health = Math.min(100, s.health + 38); s.morale = Math.min(100, s.morale + 7); heal(s, 7);
      return reply(true, 'A hot meal and a dry bed restored the company.');
    case 'ransom': {
      if (place.kind !== 'town') return reply(false, 'Find a broker in a town.');
      if (!s.prisoners) return reply(false, 'There are no prisoners to ransom.');
      const total = s.prisoners * 18;
      s.gold += total; s.prisoners = 0;
      return reply(true, `The broker paid ${total} denars.`);
    }
    case 'accept-job':
      if (s.jobs[id]) return reply(false, 'There is no new commission here.');
      s.jobs[id] = { kind: jobKind(id), start: s.victories, reward: jobKind(id) === 'supply' ? 155 : 230, claimed: false };
      diary(s, `Accepted a commission from ${place.name}.`);
      return reply(true, 'Commission added to the journal.');
    case 'claim-job': {
      if (!jobReady(s, id)) return reply(false, 'The commission is not ready to turn in.');
      const job = s.jobs[id];
      if (job.kind === 'supply') { s.food -= 12; market.food = Math.min(80, market.food + 12); }
      job.claimed = true; s.gold += job.reward; s.renown += 7; s.xp += 35;
      if (factionKeys.includes(market.owner)) s.relations[market.owner] = Math.min(100, s.relations[market.owner] + 8);
      diary(s, `Completed the ${place.name} commission.`);
      return reply(true, `Commission completed. Earned ${job.reward} denars and 7 renown.`);
    }
    case 'garrison-in':
      if (market.owner !== 'player' || market.garrison >= 150 || s.troops.militia <= s.wounded.militia) return reply(false, 'No fit militia can be transferred.');
      s.troops.militia--; market.garrison++;
      return reply(true, 'One militia transferred to the garrison.');
    case 'garrison-out':
      if (market.owner !== 'player' || !market.garrison || troopTotal(s) >= companyLimit(s)) return reply(false, 'No room or garrison troops available.');
      s.troops.militia++; market.garrison--;
      return reply(true, 'One militia joined your company.');
    case 'buy-gear': {
      const town = s.location;
      if (!town || PLACES[town].kind !== 'town' || !nearPlace(s,town) || hostile(s, town)) return reply(false, 'Equipment merchants are found in friendly towns.');
      if (!gear || s.inventory.includes(id)) return reply(false, 'That equipment is not available to purchase.');
      if (s.gold < gear.price) return insufficient();
      s.gold -= gear.price; s.inventory.push(id); s.equipped[gear.slot] = id;
      return reply(true, `${gear.name} bought and equipped.`);
    }
    case 'equip':
      if (!gear || !s.inventory.includes(id)) return reply(false, 'That equipment is not owned.');
      s.equipped[gear.slot] = id;
      return reply(true, `${gear.name} equipped.`);
    case 'train': {
      if (!troop?.upgrade || s.troops[id] <= s.wounded[id]) return reply(false, 'No fit soldiers of that rank can train.');
      const price = TROOPS[troop.upgrade].cost;
      if (s.gold < price) return insufficient();
      s.gold -= price; s.troops[id]--; s.troops[troop.upgrade]++;
      return reply(true, `Soldier promoted to ${TROOPS[troop.upgrade].name.toLowerCase()}.`);
    }
    case 'skill':
      if (!Object.hasOwn(SKILLS, id) || s.skills[id] >= 5 || unspent(s) < 1) return reply(false, 'No skill point available for that rank.');
      s.skills[id]++;
      return reply(true, `${SKILLS[id].name} is now rank ${s.skills[id]}.`);
    case 'claim-banner':
      if (s.bannerClaimed || s.renown < 70) return reply(false, 'Earn 70 renown before claiming your banner.');
      s.bannerClaimed = true; s.gold += 300; s.xp += 80;
      diary(s, 'The frontier lords recognized the Iron Company as a chartered banner.');
      return reply(true, 'Banner recognized. Earned 300 denars and 80 experience.');
    case 'contract':
      if (!faction || s.relations[id] < 10 || s.renown < 50 || s.contract) return reply(false, 'A contract needs 50 renown, +10 standing, and no conflicting oath.');
      s.contract = id; s.gold += 95; diary(s, `Signed a mercenary charter with ${factionName(id)}.`);
      return reply(true, 'Charter signed. Earn daily pay and a 95-denar advance.');
    case 'release':
      if (!s.contract) return reply(false, 'No active charter.');
      s.relations[s.contract] = Math.max(-100, s.relations[s.contract] - 6); s.contract = null;
      return reply(true, 'Charter ended. Standing fell by 6.');
    case 'parley':
      if (!faction || s.relations[id] >= 22) return reply(false, 'No gift is needed at this standing.');
      if (s.gold < 95) return insufficient();
      s.gold -= 95; s.relations[id] = Math.min(22, s.relations[id] + 12);
      return reply(true, `Gift accepted by ${factionName(id)}.`);
    default: return reply(false, 'That action is not available.');
  }
}

export function battleSpec(s, kind, id) {
  const base = {
    kind, id, health: s.health, allies: Object.fromEntries(troopKeys.map(k => [k, s.troops[k] - s.wounded[k]])),
    morale: s.morale, weapon: s.equipped.Weapon, armor: GEAR[s.equipped.Armor].armor,
    power: GEAR[s.equipped.Weapon].power + s.skills.arms * 4, horse: GEAR[s.equipped.Mount].speed,
    arrows: GEAR[s.equipped.Weapon].ammo ?? 0, backupPower: GEAR.blade.power + s.skills.arms * 4,
    hour: s.hours % 24, season: calendar(s.hours).season,
  };
  if (kind === 'practice' || (kind === 'arena' && PLACES[id]?.kind === 'town' && nearPlace(s,id) && !hostile(s,id) && s.gold >= 60 && Math.floor(s.hours/24) - s.markets[id].lastArena >= 2)) {
    return { ...base, allies: { militia:0, footman:0, archer:0, rider:0 }, health:100,
      enemies: { militia:0, footman:1, archer:0, rider:0 }, hour:12,
      name: kind === 'arena' ? `${PLACES[id].name} Tournament` : 'The Training Lists' };
  }
  if (kind === 'raid') {
    const p = s.parties.find(p => p.id === id);
    if (!nearBattle(s, p)) return null;
    const bows = Math.floor(p.strength / 4), veterans = Math.floor(p.strength / 3);
    return { ...base, name: p.id === 'raiders' ? 'The Ryven Crossing' : 'The Bramble Heath', enemies: { militia: p.strength - bows - veterans, footman: veterans, archer: bows, rider: 0 } };
  }
  if (kind === 'siege' && PLACES[id]?.kind !== 'village' && nearPlace(s, id) && ownerOf(s, id) !== 'player' && ownerOf(s,id) !== s.contract && s.renown >= 70 && ableTotal(s) >= 10) {
    const size = Math.min(96, s.markets[id].garrison);
    const bows = Math.floor(size * .3), footmen = Math.floor(size * .4);
    return { ...base, name: `Siege of ${PLACES[id].name}`, enemies: { militia: size - bows - footmen, footman: footmen, archer: bows, rider: 0 } };
  }
  return null;
}

/** Commit an entry fee before the independent arena simulation begins. */
export function reserveArena(s,id) {
  const spec=battleSpec(s,'arena',id);
  if(!spec)return null;
  s.gold-=60;
  s.markets[id].lastArena=Math.floor(s.hours/24);
  diary(s,`Entered the tournament at ${PLACES[id].name}.`);
  return spec;
}

/** Reconcile casualties (fit troops only), encounter loot, prisoner count and political consequences. */
export function settleBattle(s, spec, result) {
  if (spec.kind === 'practice') return { ...result, gold: 0, food: 0, renown: 0, prisoners: 0, wounded: 0, lost: 0 };
  const won = result.outcome === 'victory';
  if (spec.kind === 'arena') {
    const gold=won?245:0, renown=won?9:0;
    s.gold+=gold; s.renown+=renown; s.xp+=won?96:18;
    diary(s,won?`Won the ${PLACES[spec.id].name} tournament.`:`Left the ${PLACES[spec.id].name} tournament without a prize.`);
    return { ...result, gold, food:0, renown, prisoners:0, wounded:0, lost:0 };
  }
  let wounded = 0, lost = 0;
  for (const id of troopKeys) {
    const casualties = Math.min(spec.allies[id], Math.max(0, result.allyLosses[id] ?? 0));
    const injuries = Math.ceil(casualties * (won ? .68 : .4));
    s.wounded[id] += injuries;
    s.troops[id] -= casualties - injuries;
    wounded += injuries;
    lost += casualties - injuries;
  }
  const gold = won ? result.enemyDown * 13 + (spec.kind === 'siege' ? 220 : 42) : -Math.min(72, s.gold);
  const food = won ? Math.max(2, Math.floor(result.enemyDown / 2)) : 0;
  const renown = won ? 12 + result.enemyDown : 1;
  const prisoners = won ? Math.floor(result.enemyDown / 3) : 0;
  s.gold += gold; s.food += food; s.renown += renown; s.prisoners += prisoners;
  s.xp += (won ? 56 : 10) + result.personalKills * 12 + result.enemyDown * 2;
  s.morale = clamp(s.morale + (won ? 12 : -14), 0, 100);
  s.health = Math.round(clamp(result.health, 15, 100));
  s.encounterCooldown = s.hours + 6;
  halt(s);
  if (won) s.victories++;
  if (spec.kind === 'raid') {
    const p = s.parties.find(p => p.id === spec.id);
    if (p && won) { p.respawn = s.hours + 58; p.route = []; }
    else if (p) p.strength = Math.max(3, p.strength - result.enemyDown);
    if (won) s.relations.vale = Math.min(100, s.relations.vale + 4);
    s.selection = null;
  }
  if (spec.kind === 'siege') {
    const market = s.markets[spec.id];
    if (factionKeys.includes(market.owner)) s.relations[market.owner] = Math.max(-100, s.relations[market.owner] - (won ? 46 : 20));
    if (won) { market.owner = 'player'; market.garrison = 8; market.prosperity = Math.max(20, market.prosperity - 12); }
    else market.garrison = Math.max(5, market.garrison - result.enemyDown);
  }
  diary(s, `${won ? 'Victorious at' : result.outcome === 'retreat' ? 'Withdrew from' : 'Defeated at'} ${spec.name}.`);
  return { ...result, gold, food, renown, prisoners, wounded, lost };
}
