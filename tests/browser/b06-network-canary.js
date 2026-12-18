'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
  const browser=await chromium.launch({headless:true,args:['--no-proxy-server']});
  try {
    const context=await browser.newContext({serviceWorkers:'block'});
    const page=await context.newPage();
    // No interception: prove the kernel sandbox denies a non-local connection.
    await assert.rejects(page.goto('http://192.0.2.1/',{timeout:5000}),/net::ERR_(ADDRESS_UNREACHABLE|INTERNET_DISCONNECTED|CONNECTION_FAILED|NETWORK_CHANGED)/);
    let denied=0;
    await context.route('**/*',route=>{denied++;return route.abort('blockedbyclient');});
    await assert.rejects(page.goto('https://canary.invalid/',{timeout:5000}),/ERR_BLOCKED_BY_CLIENT/);
    assert.equal(denied,1);
    const control=await context.newPage();
    await control.goto('data:text/html,synthetic');
    assert.equal(await control.locator('body').innerText(),'synthetic');
    console.log('B06 canary: kernel denial, browser denial and local synthetic control passed');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
