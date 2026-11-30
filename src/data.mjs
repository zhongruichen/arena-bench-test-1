export const MAP = Object.freeze({ width: 1000, height: 720, cell: 20 });
export const SAVE_KEY = 'crown-and-clay:v1';
export const FACTIONS = Object.freeze({
  vale: { name: 'The Vale Compact', house: 'House Alder', color: '#e2b671', banner: '#553f27', seat: 'Ashford', epithet: 'Merchants and river lords', description: 'The old market charter binds the river towns and their levies into a wealthy, wary alliance.' },
  north: { name: 'The Fell Wardens', house: 'House Calder', color: '#a9c2c7', banner: '#31494b', seat: 'Blackstone', epithet: 'Keepers of the high passes', description: 'From their snowbound holds, the Wardens command the iron roads and the northern crossings.' },
  south: { name: 'The Red March', house: 'House Veyr', color: '#dfa08a', banner: '#663d32', seat: 'Ravenwatch', epithet: 'Lords of horse and heather', description: 'A league of martial border houses, famed for its mounted retainers and fierce independence.' },
  free: { name: 'Independent', color: '#b8be87', banner: '#454932', house: 'Freeholders' },
  raiders: { name: 'Outlaws', color: '#e6987c', banner: '#633229', house: 'No allegiance' },
});
export const PLACES = Object.freeze({
  ashford: { name: 'Ashford', x: 347, y: 330, kind: 'town', faction: 'vale', recruits: 'militia', stock: 32, description: 'Bright pennants hang over the ancient market bridge. Every road through the Vale seems to end at Ashford.' },
  blackstone: { name: 'Blackstone Keep', x: 674, y: 235, kind: 'castle', faction: 'north', recruits: 'footman', stock: 19, description: 'Basalt walls guard the high pass. A legion could winter behind them, provided it brought enough grain.' },
  oakhaven: { name: 'Oakhaven', x: 489, y: 223, kind: 'village', faction: 'free', recruits: 'archer', stock: 24, description: 'The woodcutters here know which paths keep a traveler out of sight of the high road.' },
  westmere: { name: 'Westmere', x: 241, y: 466, kind: 'village', faction: 'free', recruits: 'militia', stock: 30, description: 'Drying nets and fish smoke mark the western edge of the Vale. Its fields feed more than its own people.' },
  ravenwatch: { name: 'Ravenwatch', x: 822, y: 350, kind: 'castle', faction: 'south', recruits: 'rider', stock: 16, description: 'The watch fires on this old tower can be seen for miles. Neither the Vale nor the Wardens pretend to own this road.' },
  thornwick: { name: 'Thornwick', x: 469, y: 562, kind: 'town', faction: 'vale', recruits: 'footman', stock: 29, description: 'Smiths, drovers and traveling performers make a lively home inside Thornwick’s timber walls.' },
  briar: { name: 'Briar Glen', x: 806, y: 519, kind: 'village', faction: 'south', recruits: 'rider', stock: 20, description: 'A bustling horse fair fills the glen every market day.' },
  stonecross: { name: 'Stonecross', x: 662, y: 584, kind: 'village', faction: 'free', recruits: 'archer', stock: 26, description: 'Travelers leave copper coins beneath its ancient standing stones, hoping for a safe crossing.' },
  highgate: { name: 'Highgate', x: 798, y: 175, kind: 'village', faction: 'north', recruits: 'archer', stock: 22, description: 'A settlement high above the Vale, where fletchers barter arrows for grain.' },
});
// Waypoints are in the relief atlas coordinate space. The same network feeds the map and the route planner.
export const ROADS = Object.freeze([
  [[347,330],[396,303],[440,269],[489,223],[551,239],[603,258],[649,259],[674,235],[715,229],[758,207],[798,175]],
  [[241,466],[269,430],[311,409],[321,378],[347,330],[399,350],[450,347],[495,370],[535,367],[575,347],[637,346],[677,363],[724,364],[772,344],[822,350]],
  [[822,350],[823,394],[802,437],[798,475],[806,519],[765,544],[716,550],[662,584],[628,559],[594,533],[546,520],[503,543],[469,562]],
  [[241,466],[294,477],[342,500],[392,508],[439,529],[469,562]],
  [[495,370],[491,421],[481,467],[501,513],[503,543]],
  [[637,346],[642,312],[665,285],[649,259]],
]);
export const TROOPS = Object.freeze({
  militia: { name: 'Militia', role: 'Light infantry', cost: 21, wage: 1, hp: 65, damage: 16, speed: 4.6, armor: 1, color: '#aaa078', upgrade: 'footman' },
  footman: { name: 'Men-at-arms', role: 'Shield infantry', cost: 52, wage: 2, hp: 92, damage: 23, speed: 4.25, armor: 6, color: '#b5a581', upgrade: 'rider' },
  archer: { name: 'Longbowmen', role: 'Skirmishers', cost: 44, wage: 2, hp: 61, damage: 17, speed: 4.5, armor: 1, color: '#9aaf83' },
  rider: { name: 'Banner riders', role: 'Heavy cavalry', cost: 95, wage: 4, hp: 112, damage: 27, speed: 7.4, armor: 8, color: '#d0ae77' },
});
export const GEAR = Object.freeze({
  blade: { slot: 'Weapon', name: 'Iron arming sword', price: 0, power: 27, description: 'A well-used blade with a leather grip.' },
  longblade: { slot: 'Weapon', name: 'Calder longsword', price: 258, power: 38, description: '+11 strike power with a longer reach.' },
  axe: { slot: 'Weapon', name: 'Marcher axe', price: 182, power: 34, description: '+7 strike power and increased guard damage.' },
  longbow: { slot: 'Weapon', name: 'Yew warbow', price: 238, power: 34, ammo: 24, description: 'Aim with the camera and hold Guard to steady your shot. After 24 arrows, switch to your arming sword.' },
  gambeson: { slot: 'Armor', name: 'Quilted gambeson', price: 0, armor: 3, description: 'Light protection for the road.' },
  mail: { slot: 'Armor', name: 'Riveted mail', price: 285, armor: 9, description: 'Reduces incoming damage by 6 more points.' },
  courser: { slot: 'Mount', name: 'Bay courser', price: 0, speed: 8.8, description: 'A reliable horse for a wandering captain.' },
  destrier: { slot: 'Mount', name: 'Marcher destrier', price: 315, speed: 11.2, description: 'A faster warhorse for delivering mounted strikes.' },
});
export const SKILLS = Object.freeze({
  arms: { name: 'Armsmaster', icon: 'swords', description: '+4 strike damage per rank.' },
  command: { name: 'Captain', icon: 'flag', description: '+8 company capacity and higher starting morale per rank.' },
  stewardship: { name: 'Steward', icon: 'wheat', description: 'Lower upkeep and better prices per rank.' },
});
export const BADGES = Object.freeze({
  town: { icon: 'castle', path: 'M5 5 17 2 29 5V18c0 7-5 10-12 14C10 28 5 25 5 18Z' },
  castle: { icon: 'castle', path: 'M5 5 17 2 29 5V18c0 7-5 10-12 14C10 28 5 25 5 18Z' },
  village: { icon: 'home', path: 'M17 2 32 16 17 31 2 16Z' },
  player: { icon: 'horse', path: 'M5 4 17 1 29 4V19c0 6-5 10-12 14C10 29 5 25 5 19Z' },
  raider: { icon: 'swords', path: 'M6 5 17 2 28 5V20l-11 11L6 20Z' },
  caravan: { icon: 'bag', path: 'M17 3 30 17 17 30 4 17Z' },
  patrol: { icon: 'flag', path: 'M6 5 17 2 28 5V20l-11 11L6 20Z' },
});
export const MONTHS = ['Frostwane','Thawcall','Rainmoot','Bloomtide','Greengold','Suncrest','Haywake','Emberfall','Hearthrise','Mistwane','Snowkeep','Longnight'];
