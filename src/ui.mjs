import { FACTIONS, GEAR, PLACES, SKILLS, TROOPS } from './data.mjs';
import { ableTotal, battleSpec, calendar, closestRaider, companyLimit, factionName, foodPrice, goldText, hostile, jobKind, jobReady, level, nearBattle, nearPlace, ownerOf, questProgress, rations, recruitPrice, tier, troopTotal, unspent, wages, woundedTotal } from './campaign.mjs';
import { distance } from './routes.mjs';

export const icon = name => `<svg class="icon" aria-hidden="true" focusable="false"><use href="#${name}"/></svg>`;
export const crest = () => '<svg class="crest" aria-hidden="true" focusable="false"><use href="#crest"/></svg>';
export const escapeHTML = text => String(text).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const label = text => `<span class="section-label"><i></i>${text}</span>`;
const btn = (text, action, id='', { type='secondary', disabled=false, glyph='', arg='', end='' }={}) => `<button type="button" class="${type}" data-action="${action}"${id?` data-id="${id}"`:''}${arg?` data-arg="${arg}"`:''}${disabled?' disabled':''}>${glyph?icon(glyph):''}${text}${end?icon(end):''}</button>`;
const link = (text,panel) => `<button type="button" data-panel="${panel}">${text} ${icon('chevron')}</button>`;
const progress = (current, max, title) => `<div class="progress" role="progressbar" aria-label="${title}" aria-valuemin="0" aria-valuenow="${Math.round(Math.max(0,Math.min(current,max)))}" aria-valuemax="${max}" style="--pct:${Math.max(0,Math.min(100,current/max*100))}%"><i></i></div>`;
const actions = (...items) => `<div class="row-actions">${items.join('')}</div>`;
const card = (title,body,mark='')=>`<section class="panel-card"><h3>${mark?icon(mark)+' ':''}${title}</h3>${body}</section>`;
const stat = (k,v) => `<div class="panel-stat"><span>${k}</span><strong>${v}</strong></div>`;
const grid = (...cards) => `<div class="panel-grid">${cards.join('')}</div>`;
const signed = n => n>0?`+${n}`:String(n);

export function resourcesHTML(s){
  const metrics = [['coin',goldText(s.gold),'Denars'],['people',`${troopTotal(s)} / ${companyLimit(s)}`,'Troops'],['wheat',s.food,'Rations'],['shield',s.morale,'Morale']];
  return metrics.map(([mark,n,title])=>`<div class="resource">${icon(mark)}<div><strong>${n}</strong><small>${title}</small></div></div>`).join('');
}

function overview(s) {
  const stats = [['people',troopTotal(s),'Troops',''],['heart',woundedTotal(s),'Wounded','hurt'],['smile',s.morale,'Morale','good']];
  return `<div class="section-title">${label('YOUR COMPANY')}${link('Manage','company')}</div>
  <article class="company-card"><div class="company-art">${crest()}<h2>The Iron Company</h2><p>${tier(s)} <b aria-hidden="true">·</b> Renown ${s.renown}</p></div>
    <div class="company-stats">${stats.map(([mark,value,title,tone])=>`<div class="company-stat">${icon(mark)}<strong class="${tone}">${value}</strong><small>${title}</small></div>`).join('')}</div>
  </article>`;
}

function objective(s) {
  const step = questProgress(s);
  const message = s.bannerClaimed ? 'Your banner is recognized across the frontier.' : 'Build your reputation across the Marchlands.';
  return `<section class="side-group"><div class="section-title">${label(s.bannerClaimed?'COMPLETED OBJECTIVE':'ACTIVE OBJECTIVE')}${link('Journal','journal')}</div>
      <article class="quest-card"><div class="quest-top"><span class="side-emblem">${icon('flag')}</span><div><h3>A Banner of Your Own</h3><p>${message}</p></div></div>
      <div class="quest-meta"><span>Company renown</span><span>${step} / 70</span></div>${progress(step,70,'Company renown')}</article></section>`;
}

function encounterSide(s) {
  const p=s.parties.find(p=>p.id===s.selection&&p.kind==='raider'&&!p.respawn)??closestRaider(s);
  if (!p) return `<section class="side-group"><div class="section-title">${label('FRONTIER REPORT')}</div><article class="quest-card"><div class="quest-top"><span class="side-emblem">${icon('shield')}</span><div><h3>The roads are clear</h3><p>Visit a settlement to restock, recruit, or take a commission.</p></div></div></article></section>`;
  const nearby=nearBattle(s,p), chasing=s.journey?.context===p.id;
  return `<section class="side-group"><div class="section-title">${label('FIELD ENCOUNTER')}</div>
    <article class="encounter-card"><div class="encounter-top"><span class="side-emblem red">${icon('swords')}</span><div><h3>${nearby?'Raider Band Nearby':p.name}</h3><p>${p.strength} outlaws <b aria-hidden="true">·</b> ${p.id==='raiders'?'Ryven Crossing':'Bramble Heath'}</p></div></div>
    ${chasing?btn('Halt pursuit','halt','',{glyph:'pause'}):btn(nearby?'Engage Raiders':'Approach Raiders',nearby?'raid':'approach',p.id,{type:'primary',glyph:nearby?'swords':'horse',end:'arrow'})}</article></section>`;
}

function selectedSide(s) {
  const id=s.selection??s.location;
  const place=PLACES[id];
  if(!place) {
    const p=s.parties.find(p=>p.id===id&&p.kind!=='raider'&&!p.respawn);
    if(!p)return '';
    return `<section class="side-group"><div class="section-title">${label('PARTY INTELLIGENCE')}${btn('Dismiss','deselect')}</div><article class="quest-card"><div class="quest-top"><span class="side-emblem">${icon(p.kind==='caravan'?'bag':'flag')}</span><div><h3>${p.name}</h3><p>${factionName(p.faction)} · ${p.strength} retainers</p></div></div></article></section>`;
  }
  const at=nearPlace(s,id);
  const following=s.journey?.context===id;
  return `<section class="side-group"><div class="section-title">${label(at?'AT SETTLEMENT':'TRAVEL DESTINATION')}${at?'':`<button data-action="deselect" title="Dismiss selection" aria-label="Dismiss selection">${icon('close')}</button>`}</div>
    <article class="quest-card settlement-side"><div class="quest-top"><span class="side-emblem">${icon(place.kind==='village'?'home':'castle')}</span><div><h3>${place.name}</h3><p>${factionName(ownerOf(s,id))} · ${place.kind[0].toUpperCase()+place.kind.slice(1)}</p></div></div>
    ${actions(at?btn('Enter settlement','settlement',id,{type:'primary',glyph:'castle',end:'arrow'}):following?btn('Halt march','halt','',{glyph:'pause'}):btn('March here','march',id,{type:'primary',glyph:'horse',end:'arrow'}),!at?btn('Inspect','settlement',id):'')}
    </article></section>`;
}

export function sidebarHTML(s) {
  return `${overview(s)}${selectedSide(s)||objective(s)}${encounterSide(s)}
    <div class="side-footer">${btn('Set Camp','camp','',{glyph:'camp'})}${btn('Field Notes','notes','',{glyph:'book'})}</div>`;
}

const panel = (title,kicker,subtitle,body) => `<header class="panel-head"><span class="eyebrow"><i></i>${kicker}</span><h2 id="panel-title">${title}</h2><p>${subtitle}</p><button type="button" class="icon-btn panel-close" data-action="close" aria-label="Close panel">${icon('close')}</button></header>
<section class="panel-body"><div id="panel-message" role="status"></div>${body}</section>`;

const logHTML = s => `<ul class="log">${s.log.length?s.log.map(e=>`<li><small>${calendar(e.at).date}</small> <b>·</b> ${escapeHTML(e.text)}</li>`).join(''):'<li>No field entries yet.</li>'}</ul>`;

function companyPanel(s) {
  const list=Object.entries(TROOPS).map(([id,t])=> {
    const next = TROOPS[t.upgrade];
    return `<div class="panel-stat"><span><strong>${s.troops[id]} × ${t.name}</strong><small>${t.role} · ${s.wounded[id]} wounded · ${t.wage} denars/day each</small></span>
      ${next?btn(`Promote · ${next.cost}`,'train',id,{disabled:s.gold<next.cost || s.troops[id]<=s.wounded[id]}):'<small>Specialist</small>'}</div>`;
  }).join('');
  const skills = Object.entries(SKILLS).map(([id,skill])=>card(`${skill.name} · ${s.skills[id]}/5`, `<p>${skill.description}</p>${actions(btn('Spend point','skill',id,{disabled:unspent(s)<1||s.skills[id]>=5}))}`,skill.icon));
  return panel('The Iron Company','COMPANY',`${tier(s)} · ${troopTotal(s)} / ${companyLimit(s)} soldiers · ${ableTotal(s)} fit for battle`,
    card('Company roster',list,'people') + grid(card('Readiness',stat('Wages / day',`${wages(s)} denars`)+stat('Rations / day',rations(s))+stat('Prisoners',s.prisoners),'wheat'),card('Captain',stat('Level',level(s))+stat('Health',`${s.health}%`)+stat('Unspent skill points',unspent(s)),'shield'),...skills));
}

function inventoryPanel(s) {
  const market=s.location&&PLACES[s.location]?.kind==='town'&&!hostile(s,s.location);
  const owned=s.inventory.map(id=> {
    const gear=GEAR[id];
    return card(gear.name,`<p>${gear.slot} · ${gear.description}</p>${actions(btn(s.equipped[gear.slot]===id?'Equipped':'Equip','equip',id,{disabled:s.equipped[gear.slot]===id}))}`,gear.slot==='Mount'?'horse':gear.slot==='Armor'?'shield':'swords');
  });
  const stock=Object.entries(GEAR).filter(([id])=>!s.inventory.includes(id)).map(([id,gear])=>card(gear.name,`<p>${gear.description}</p>${actions(btn(`Buy · ${gear.price}`,'buy-gear',id,{type:'primary',disabled:s.gold<gear.price,glyph:'coin'}))}`));
  return panel('Inventory','QUARTERMASTER',`${goldText(s.gold)} denars · ${s.food} rations · ${s.prisoners} prisoners`,
    `<h4>Field kit</h4>${grid(...owned)}<h4>Merchant stock</h4>${market?(stock.length?grid(...stock):'<p class="panel-note">You own all available equipment.</p>'):'<p class="panel-note">Visit Ashford or Thornwick to purchase new gear.</p>'}`);
}

function journalPanel(s) {
  const jobs=Object.entries(s.jobs).map(([id,j])=>{
    const subtitle=j.kind==='supply'?'Deliver 12 rations to the village stores.':'Win a battle after taking this commission.';
    const here=nearPlace(s,id)&&!hostile(s,id);
    return card(`${PLACES[id].name} · ${j.claimed?'Completed':jobReady(s,id)?'Ready to turn in':'In progress'}`,`<p>${subtitle} Reward: ${j.reward} denars.</p>${j.claimed?'':actions(here?btn('Claim reward','claim-job',id,{disabled:!jobReady(s,id),type:'primary'}):btn('Travel to settlement','march',id,{glyph:'horse'}))}`,'book');
  });
  const main=`<p>Reach 70 company renown to secure a chartered banner and stake a claim to the frontier. Victories and completed commissions increase renown.</p><div class="quest-meta"><span>Company renown</span><span>${questProgress(s)} / 70</span></div>${progress(questProgress(s),70,'Company renown')}${actions(btn(s.bannerClaimed?'Reward received':'Claim banner · 300 denars','claim-banner','',{disabled:s.bannerClaimed||s.renown<70,type:'primary',glyph:'flag'}))}`;
  return panel('Journal','CAMPAIGN RECORD','Your ambitions, commissions and the events that shape the company.',card('A Banner of Your Own',main,'flag')+jobs.join('')+card('Field entries',logHTML(s),'book'));
}

function realmPanel(s) {
  const f=Object.entries(FACTIONS).filter(([id])=>id in s.relations).map(([id,data])=>card(data.name,
    `<p><strong>${data.house}</strong> · ${data.epithet}</p><p>${data.description}</p>${stat('Standing',signed(s.relations[id]))}${stat('Seat',data.seat)}${actions(btn('Send gift · 95','parley',id,{disabled:s.gold<95||s.relations[id]>=22}),btn('Seek a charter','contract',id,{type:'primary',disabled:!!s.contract||s.renown<50||s.relations[id]<10}))}`,'flag'));
  const claims=Object.entries(s.markets).filter(([,m])=>m.owner==='player').map(([id,m])=>stat(PLACES[id].name,`${m.garrison} garrison`)).join('')||'<p>No holdings yet. Earn 70 renown and bring at least 10 fit troops to lay siege to a fortified settlement.</p>';
  return panel('The Realm','FACTIONS & HOLDINGS','Independent houses vie for the roads, market charters and high passes.',
    card('Your allegiance',`<p>${s.contract?`Contracted to ${factionName(s.contract)}. Daily pay: ${Math.ceil(troopTotal(s)/2)} denars.`:'You owe allegiance to no house. A charter requires 50 renown and +10 standing.'}</p>${s.contract?actions(btn('Renounce charter','release','',{type:'danger'})):''}`,'shield')+grid(...f)+card('Company holdings',claims,'castle'));
}

function settlementPanel(s,id) {
  const place=PLACES[id];
  if(!place)return null;
  const market=s.markets[id], at=nearPlace(s,id), closed=hostile(s,id), mine=market.owner==='player';
  const siege=!!battleSpec(s,'siege',id);
  const intro=place.description;
  let body=grid(card('Steward’s ledger',stat('Prosperity',market.prosperity)+stat('Garrison',market.garrison)+stat('Grain in stock',market.food),'castle'),
    card(at?'Company orders':'Travel orders',`<p>${at?(closed?'The gates are shut to you.':'The company is encamped beside the settlement.'):s.journey?.context===id?'Your company is on the road here.':'Travel here to access the local market and company services.'}</p>${actions(!at?btn('March here','march',id,{type:'primary',glyph:'horse'}):btn('Return to map','close'),at&&place.kind!=='village'&&!mine?btn('Lay siege','siege-preview',id,{type:'danger',disabled:!siege,glyph:'swords'}):'')}`, 'flag'));
  if(at&&!closed) {
    const qty=Math.max(0,Math.min(3,market.recruits,companyLimit(s)-troopTotal(s)));
    const cost=foodPrice(s,id), rec=recruitPrice(s,id)*qty;
    const j=s.jobs[id];
    body+=grid(
      card('Provisions',`<p>${market.food} available · ${cost} denars per ration</p>${actions(btn(`Buy 5 · ${cost*5}`,'buy-food',id,{type:'primary',disabled:s.gold<cost*5||market.food<5}),btn(`Buy 1 · ${cost}`,'buy-food',id,{arg:'1',disabled:s.gold<cost||!market.food}),btn(`Sell 5 · ${Math.max(1,cost-3)*5}`,'sell-food',id,{disabled:s.food<5||market.food>75}))}`,'wheat'),
      card('Recruit volunteers',`<p>${market.recruits} ${TROOPS[place.recruits].name.toLowerCase()} available. ${Math.max(0,companyLimit(s)-troopTotal(s))} free slots.</p>${actions(btn(qty?`Recruit ${qty} · ${rec}`:'No open slots or recruits','recruit',id,{type:'primary',disabled:!qty||s.gold<rec}))}`,'people'),
      card('Rest and recovery',`<p>Recover health and morale and return up to seven wounded soldiers to duty.</p>${actions(btn('Rest · 28','inn',id,{disabled:s.gold<28}))}`,'camp'),
      card('Local commission',`<p>${j?.claimed?'Commission completed.':jobKind(id)==='supply'?'The reeve needs 12 rations. Reward: 155 denars.':'The bailiff pays 230 denars for a victory against the frontier outlaws.'}</p>${actions(j?.claimed?'':j?btn('Turn in','claim-job',id,{type:'primary',disabled:!jobReady(s,id)}):btn('Accept commission','accept-job',id))}`,'book'),
    );
    if(place.kind==='town') body+=grid(card('Armorer',`<p>Trade for weapons, protection and mounts.</p>${actions(btn('Browse equipment','open-inventory','',{glyph:'bag'}))}`,'shield'),card('Ransom broker',`<p>${s.prisoners} prisoners in camp. The broker pays 18 denars each.</p>${actions(btn('Ransom prisoners','ransom',id,{disabled:!s.prisoners}))}`,'coin'));
    if(place.kind==='town') {
      const entry=!!battleSpec(s,'arena',id);
      body+=card('Tournament lists', `<p>The town hosts unmounted duels every two days. Entry is 60 denars; victory brings 245 denars, experience and renown.</p>${actions(btn('Enter tournament · 60','arena',id,{type:'primary',glyph:'swords',disabled:!entry}))}`,'flag');
    }
    if(mine) body+=card('Manage garrison',`<p>${market.garrison} militia defend this holding. Income is paid daily after garrison upkeep.</p>${actions(btn('Deposit militia','garrison-in',id,{disabled:s.troops.militia<=s.wounded.militia||market.garrison>=150}),btn('Withdraw militia','garrison-out',id,{disabled:!market.garrison||troopTotal(s)>=companyLimit(s)}))}`,'castle');
  }
  return panel(place.name,`${place.kind.toUpperCase()} · ${factionName(market.owner).toUpperCase()}`,intro,body);
}

function encounterPanel(s,id,siege) {
  const p=s.parties.find(p=>p.id===id&&!p.respawn);
  const spec=battleSpec(s,siege?'siege':'raid',id);
  if ((!siege&&!p) || (siege&&!spec)) return null;
  const description=siege?'The outer gate is open, but the garrison holds the courtyard. Lead your company inside and break its defense.':p.id==='raiders'?'A band of deserters has been preying on travelers near the Ryven Crossing. They are preparing to stand their ground.':'Bramble Deserters have made a camp on the old heath. Veterans and bowmen defend their lines.';
  const strength=siege?s.markets[id].garrison:p.strength;
  const info=grid(card('Iron Company',stat('Fit soldiers',ableTotal(s))+stat('Morale',s.morale),'shield'),card(siege?'Garrison':p.name,stat('Opposing force',strength)+stat('Ground',siege?'Fortified keep':'Open field'),'swords'));
  return panel(siege?spec.name:p.name,siege?'SIEGE COUNCIL':'FIELD ENCOUNTER',description, info+
    actions(spec?btn('Lead the battle',siege?'siege':'raid',id,{type:'primary',glyph:'swords',end:'arrow'}):btn('Approach raiders','approach',id,{type:'primary',glyph:'horse'}),btn('Return to map','close')));
}

function outcomePanel(r) {
  const title=r.outcome==='victory'?'Victory':r.outcome==='retreat'?'Withdrawal':'Defeat';
  const subtitle=r.kind==='practice'?'Practice results do not affect the campaign.':r.kind==='arena'?'The duel is over. Tournament injuries do not carry over to the campaign.':r.outcome==='victory'?'Your company holds the field. Spoils and casualties have been recorded.':'The survivors regrouped. Losses and wounds will follow you on the road.';
  return panel(title,r.name.toUpperCase(),subtitle,
    grid(card('Spoils',stat('Denars',signed(r.gold))+stat('Rations',signed(r.food))+stat('Renown',signed(r.renown))+stat('New prisoners',r.prisoners),'coin'),card('Battle record',stat('Enemies down or driven off',r.enemyDown)+stat('Personal takedowns',r.personalKills)+stat('Soldiers wounded',r.wounded)+stat('Soldiers lost',r.lost),'swords'))+
    actions(btn('Return to campaign','close','',{type:'primary',glyph:'map',end:'arrow'})));
}

export function panelHTML(s,name,id,report) {
  switch(name) {
    case 'company':return companyPanel(s);
    case 'inventory':return inventoryPanel(s);
    case 'journal':return journalPanel(s);
    case 'realm':return realmPanel(s);
    case 'settlement':return settlementPanel(s,id);
    case 'encounter':return encounterPanel(s,id,false);
    case 'siege-preview':return encounterPanel(s,id,true);
    case 'outcome':return report?outcomePanel(report):null;
    case 'notes':return panel('Field Notes','COMPANY LOG','Recent movements, losses, and decisions.',card('Campaign chronicle',logHTML(s),'book'));
    case 'camp':return panel('Camp on the Road','COMPANY ORDERS','Make camp and tend to your company, or drill in the training enclosure.',
      grid(card('Rest until dawn',`<p>Advance to the next sunrise. If the day changes, the company pays wages and heals faster on a full ration.</p>${actions(btn('Rest until dawn','rest','',{type:'primary',glyph:'camp'}))}`,'sun'),card('Sparring practice',`<p>Train against a single opponent. Test movement, guard and strike directions without risking equipment or soldiers.</p>${actions(btn('Enter the lists','practice','',{glyph:'swords'}))}`,'shield')));
    case 'settings':return panel('Campaign Settings','PREFERENCES','Changes are saved locally on this device.',
      grid(card('Sound',`<p>Battle wind, hoofbeats, steel and orders.</p>${actions(btn(s.settings.sound?'Sound on · turn off':'Sound off · turn on','sound'))}`),card('Camera motion',`<p>Reduce camera bob and environmental sway.</p>${actions(btn(s.settings.reducedMotion?'Reduced · use normal':'Normal · reduce motion','motion'))}`),card('New campaign',`<p>Start again from the Ryven Crossing. This replaces the current local save.</p>${actions(btn('Start a new campaign','confirm-reset','',{type:'danger'}))}`)));
    case 'confirm-reset':return panel('Abandon this campaign?','START OVER','This erases your current local save and returns the Iron Company to its starting state.',actions(btn('Keep my company','settings'),btn('Erase and restart','reset','',{type:'danger'})));
    case 'help':return panel('Field Manual','CONTROLS','The Marchlands respond to both mouse and touch.',
      grid(card('Campaign map',`<p>Click a settlement or point on land to march there. Drag to pan; scroll or pinch to zoom. Use the target button to center your company.</p><p><strong>Space:</strong> pause or resume. <strong>M/P/I/J/R:</strong> map, company, inventory, journal, realm.</p>`,'map'),
      card('Battle controls',`<p><strong>WASD:</strong> move. <strong>Q/E:</strong> turn. Drag to turn, or press <strong>F</strong> to lock the mouse. <strong>Shift:</strong> sprint. <strong>H:</strong> mount or dismount.</p><p><strong>Click:</strong> strike. <strong>Right click:</strong> guard. The last mouse direction selects the swing or guard; use <strong>arrow keys</strong> to choose it directly. Touch: drag the view, use the directional pad and choose a strike direction.</p>`,'swords'),
      card('Company orders',`<p><strong>1 Hold:</strong> form a line at your position. <strong>2 Follow:</strong> move with the company. <strong>3 Charge:</strong> advance by troop role. Orders also work from the on-screen buttons.</p>`,'flag'),
      card('Camp and trade','<p>Buy rations and recruit at settlements. Marching time consumes wages and food. Make camp or rest at an inn to return wounded soldiers to service. Earn renown to take fortified holdings.</p>','camp')));
    default:return null;
  }
}
