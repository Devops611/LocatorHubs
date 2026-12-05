const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROME_PATH});
  try {
    const page = await browser.newPage({ignoreHTTPSErrors:true, timezoneId:'America/Chicago'});
    page.on('response', response => {
      if(response.status() >= 400) console.error(response.status(), new URL(response.url()).pathname);
    });
    await page.goto('https://localhost:8443');
    await page.getByLabel('Email', {exact:true}).fill(process.env.STAGING_EMAIL);
    await page.getByLabel('Password', {exact:true}).fill(process.env.STAGING_PASSWORD);
    await page.getByRole('button',{name:'Sign in',exact:true}).click();
    await page.getByRole('heading',{name:'Weekly schedule'}).waitFor();
    const name = 'Overnight ' + Date.now();
    await page.getByLabel('Shift name').fill(name);
    await page.getByLabel('Start time').fill('20:00');
    await page.getByLabel('End time').fill('04:00');
    await page.getByLabel('Sat',{exact:true}).check();
    await page.getByRole('button',{name:'Save shift'}).click();
    await page.getByRole('button',{name,exact:true}).first().waitFor();
    await page.reload();
    for (const [day,time] of [['Saturday','20:00–24:00'],['Sunday','00:00–04:00']]) {
      const cell=page.locator('article').filter({has:page.getByRole('heading',{name:day,exact:true})});
      await cell.getByRole('button',{name,exact:true}).waitFor();
      assert.ok((await cell.innerText()).includes(time));
    }
    await page.getByRole("navigation",{name:"Portal navigation"}).getByRole("link",{name:"Places and routes"}).click();
    async function preview(suffix, points) {
      const title = suffix + ' ' + Date.now();
      await page.getByLabel('Preset name').fill(title);
      await page.getByLabel('Waypoints', {exact:false}).fill(points);
      await page.getByRole('button',{name:'Save preset'}).click();
      await page.getByRole('button',{name:'Preview '+title,exact:true}).click();
    }
    await preview('Doha pin','25.2854,51.5310');
    assert.ok(await page.getByRole('button',{name:'Play preview'}).isDisabled());
    await preview('Doha route','25.2854,51.5310\n25.285427,51.5310\n25.285454,51.5310');
    const marker=page.getByTestId('sim-marker');
    const start=await marker.getAttribute('cy');
    await page.getByRole('button',{name:'Play preview'}).click();
    await page.waitForFunction(y=>Number(document.querySelector('[data-testid="sim-marker"]').getAttribute('cy'))<Number(y)-15,start);
    await page.getByRole('button',{name:'Pause preview'}).click();
    const stopped=await marker.getAttribute('cy');
    await page.waitForTimeout(350);
    assert.equal(await marker.getAttribute('cy'),stopped);
    await page.getByLabel('Preview speed').selectOption('10');
    await page.getByRole('button',{name:'Play preview'}).click();
    await page.getByText('Route complete · 6.0 / 6.0 m',{exact:true}).waitFor();
    const endpoint=page.locator('svg[aria-label="North-up waypoint map"] circle').nth(2);
    assert.equal(await marker.getAttribute('cy'),await endpoint.getAttribute('cy'));
    await page.getByRole('button',{name:'Reset preview'}).click();
    assert.equal(await marker.getAttribute('cy'),start);
    console.log('Chrome: static pin, moving marker, pause, speed change, endpoint and reset passed.');
    const cookie = (await page.context().cookies()).find(c=>c.name==='portal');
    assert.ok(cookie.secure && cookie.httpOnly && cookie.sameSite==='Strict');
    await page.getByLabel('Profile menu').click();
    await page.getByRole('button',{name:'Sign out'}).click();
    await page.getByRole('heading',{name:'Portal sign-in'}).waitFor();
    console.log('Browser login, overnight assignment, reload, secure cookie and logout passed.');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
