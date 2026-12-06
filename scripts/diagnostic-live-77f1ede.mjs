import { chromium, devices } from '@playwright/test';
import assert from 'node:assert/strict';
const browser = await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const base = 'https://readinesss.github.io/hobong/';
try {
  for (const device of ['Desktop Chrome', 'iPhone 13']) {
    const context = await browser.newContext({...devices[device], reducedMotion:'reduce'});
    const page = await context.newPage();
    const errors = [];
    const outside = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => {
      if (!r.url().startsWith(base) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) outside.push(r.url());
    });
    const response = await page.goto(base + '?verify=77f1ede');
    assert.equal(response.status(),200);
    await page.getByRole('button',{name:'새로 시작',exact:true}).waitFor();
    const world = await page.goto(base + 'world.html?verify=77f1ede');
    assert.equal(world.status(),200);
    const map = page.getByRole('button',{name:/^탐험 지도/});
    await map.waitFor();
    await page.getByRole('button',{name:'메뉴 ☰',exact:true}).click();
    await page.getByLabel('그래픽 품질').selectOption('low');
    await page.getByLabel('집 꾸미기').selectOption('lantern');
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('hobong.world.v1') ?? '{}').life?.decoration === 'lantern');
    await page.reload();
    await map.waitFor();
    await page.getByRole('button',{name:'메뉴 ☰',exact:true}).click();
    assert.equal(await page.getByLabel('집 꾸미기').inputValue(),'lantern');
    assert.deepEqual(errors,[]);
    assert.deepEqual(outside,[]);
    console.log('LIVE_BROWSER_PASS',device, 'public HTTP, onboarding, world menu, quality, storage/reload, zero page errors');
    await context.close();
  }
} finally { await browser.close(); }
