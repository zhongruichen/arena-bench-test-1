// Optional real-browser verification. See README for the one-time Playwright setup.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { makeStandalone } from '../tools/standalone.mjs';

const { chromium } = await import('playwright').catch(() => {
  throw new Error('Install Playwright first: npm install --no-save --package-lock=false playwright && npx playwright install --with-deps chromium');
});
const output=resolve('build/browser');
await mkdir(output,{recursive:true});
const file=resolve(output,'CrownAndClay.html');
await writeFile(file,makeStandalone());
const host=spawn(process.execPath,['tools/serve.mjs','--port','0'],{stdio:['ignore','pipe','inherit']});
let browser;
try {
  const [line]=await once(host.stdout,'data');
  const origin=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
  assert(origin);
  browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader']});
  const errors=[];
  const track=page=>{page.on('pageerror',e=>errors.push(e.message));return page;};
  const desktop=track(await browser.newPage({viewport:{width:1440,height:900}}));
  await desktop.goto(origin);
  await desktop.getByRole('heading',{name:'The Marchlands',exact:true}).waitFor();
  await desktop.locator('#sidebar').getByText('The Iron Company').waitFor();
  await desktop.locator('.terrain').evaluate(image=>image.decode());
  await desktop.screenshot({path:resolve(output,'desktop.png')});
  const initial=await desktop.locator('#map-world').evaluate(el=>el.style.transform);
  await desktop.getByRole('button',{name:'Zoom in',exact:true}).click();
  assert.notEqual(await desktop.locator('#map-world').evaluate(el=>el.style.transform),initial);
  await desktop.getByRole('button',{name:'Zoom out',exact:true}).click();
  await desktop.getByRole('button',{name:'Ashford',exact:true}).click();
  await desktop.getByRole('dialog').getByRole('heading',{name:'Ashford',exact:true}).waitFor({timeout:10000});
  await desktop.getByRole('button',{name:/Buy 5/}).click();
  await desktop.getByRole('button',{name:/Recruit 3/}).click();
  await desktop.reload();
  await desktop.locator('#sidebar').getByText('AT SETTLEMENT').waitFor();
  assert.match(await desktop.locator('#resources').innerText(),/31 \/ 39/);
  assert.match(await desktop.locator('#resources').innerText(),/41\s+Rations/i);
  await desktop.close();

  const mobile=track(await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true}));
  await mobile.goto(origin);
  const atlas=mobile.locator('.terrain');await atlas.evaluate(image=>image.decode());
  assert(await mobile.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  await mobile.screenshot({path:resolve(output,'mobile.png')});
  await mobile.getByRole('button',{name:'Ryven Raiders, 14 outlaws',exact:true}).tap();
  await mobile.getByRole('button',{name:'Lead the battle'}).tap();
  await mobile.locator('#battle-canvas').waitFor({state:'visible'});
  await mobile.getByRole('button',{name:'3 Charge'}).tap();
  assert.equal(await mobile.getByRole('button',{name:'3 Charge'}).getAttribute('aria-pressed'),'true');
  assert(await mobile.getByRole('button',{name:'Strike',exact:true}).isVisible());
  await mobile.screenshot({path:resolve(output,'battle-mobile.png')});
  await mobile.getByRole('button',{name:'Retreat',exact:true}).tap();
  await mobile.getByRole('button',{name:'Order retreat'}).tap();
  await mobile.getByRole('heading',{name:'Withdrawal',exact:true}).waitFor();
  await mobile.close();

  const offline=await browser.newContext({offline:true});
  const solo=track(await offline.newPage());
  await solo.goto(pathToFileURL(file).href);
  await solo.getByRole('button',{name:'Engage Raiders',exact:true}).waitFor();
  await solo.locator('.terrain').evaluate(image=>image.decode());
  await solo.getByRole('button',{name:'Engage Raiders',exact:true}).click();
  await solo.locator('#battle-canvas').waitFor({state:'visible'});
  await solo.getByRole('button',{name:'3 Charge'}).click();
  await solo.getByRole('heading',{name:'Victory',exact:true}).waitFor({timeout:60000});
  assert.deepEqual(errors,[]);
  console.log(`Desktop, touch campaign, battle and offline checks passed. Screenshots: ${output}`);
} finally {
  await browser?.close();
  host.kill();
}
