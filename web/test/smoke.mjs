// Run after npm run build. Set BROWSER_CHANNEL=chrome on a desktop with Chrome installed.
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const {chromium} = require('playwright-core');
const port = 3197;
const url = 'http://127.0.0.1:'+port;
const server = spawn(process.execPath,[require.resolve('next/dist/bin/next'),'start','-H','127.0.0.1','-p',String(port)],{stdio:'inherit',windowsHide:true});
let browser;
try {
  for(let i=0;i<90;i++){
    if (server.exitCode!==null) throw new Error('Local server failed');
    if(await fetch(url+'/judge').then(r=>r.ok).catch(()=>false)) break;
    await new Promise(r=>setTimeout(r,1000));
  }
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||undefined,headless:true});
  // Reject invalid input before consulting the simulator key or chain.
  for(const body of [null, {merchant:42}, {merchant:'0x1111111111111111111111111111111111111111',paymentCount:-1}]){
    const response=await fetch(url+'/api/simulate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
    assert.equal(response.status,400);
  }
  for(const width of [390,1366]){
    const page=await browser.newPage({viewport:{width,height:850}});
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.goto(url,{waitUntil:'load',timeout:90000});
    await page.getByText(/verified revenue pilot/).first().waitFor();
    assert.equal(await page.locator('#launch a').count(),2);
    const ledger=page.locator('main section').first();
    const view=async name=>ledger.getByRole('tab',{name,exact:true}).click();
    await view('Merchant');
    await ledger.getByText('$300.00',{exact:true}).waitFor();
    await view('Auditor');
    await ledger.getByText('Shared snapshot').waitFor();
    await ledger.getByText('$500.00',{exact:true}).waitFor();
    assert.equal(await ledger.getByText('$300.00',{exact:true}).count(),0);
    await view('Lender');
    await ledger.getByText('$400',{exact:true}).waitFor();
    await view('Public');
    assert.doesNotMatch(await ledger.innerText(),/\$[0-9]/);
    await page.getByRole('link',{name:'Try interactive demo'}).click();
    await page.waitForURL(url+'/judge');
    assert.equal(await page.getByRole('button',{name:'Connect',exact:true}).count(),0);
    await page.getByRole('button',{name:'Public',exact:true}).click();
    await page.getByText('Amount sealed',{exact:false}).first().waitFor();
    for(let i=0;i<5;i++) await page.getByRole('button',{name:'Next step'}).click();
    await page.getByText('Repaid',{exact:true}).first().waitFor();
    await page.getByRole('button',{name:'Lender',exact:true}).click();
    await page.getByText('$432 collected',{exact:true}).waitFor();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await page.getByRole('button',{name:'Try a different amount',exact:true}).click();
    await page.getByText('Declined',{exact:true}).waitFor();
    await page.getByLabel('Requested advance').fill('250');
    await page.getByText('Approved',{exact:true}).waitFor();
    await page.getByLabel('Refund to buyer A').fill('150');
    await page.getByText('Declined',{exact:true}).waitFor();
    await page.getByText(/projected repayments total \$210/).waitFor();
    await page.getByRole('link',{name:'Explore all scenarios'}).click();
    await page.getByRole('link',{name:'Plan repayment'}).click();
    await page.getByText('130 days',{exact:true}).first().waitFor();
    await page.getByText('Shortfall',{exact:true}).waitFor();
    await page.locator('input[type=number]').first().fill('150');
    await page.getByText('Fits the simulated term').waitFor();
    await page.getByRole('link',{name:'Test refunds and verified sales'}).click();
    await page.getByRole('button',{name:'Refund',exact:true}).click();
    await page.getByText('Declined',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Full payoff'}).click();
    await page.getByText('Paid by day 90').waitFor();
    await page.getByRole('button',{name:'Public',exact:true}).click();
    assert.equal(await page.locator('input').count(),0);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await page.getByRole('link',{name:'Verified revenue pilot'}).click();
    await page.getByRole('heading',{name:'From checkout to eligible sales'}).waitFor();
    await page.getByText(/A simulated issuer knows the test order amount.*Zama FHE/).waitFor();
    await page.getByText(/Upgraded pilot receipts/).click();
    assert.equal(await page.getByRole('link',{name:/^Pilot transaction /}).count(),17);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await page.getByText(/One-day test/).first().click();
    await page.getByText(/Single-day request declined/).first().waitFor();
    assert.equal(await page.getByRole('link',{name:'Receipt',exact:true}).count(),17);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await page.getByText(/Second day \/ /).click();
    await page.getByRole('link',{name:'collect',exact:true}).waitFor();
    await page.getByText(/largest whole-cent advance/).waitFor();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    assert.deepEqual(errors,[]);
    console.log('Verified replay, role switching, planner, sandbox and pilot at',width);
    await page.close();
  }
} finally {
  await browser?.close();
  if(server.exitCode===null){const exited=once(server,'exit');server.kill();await exited;}
}
