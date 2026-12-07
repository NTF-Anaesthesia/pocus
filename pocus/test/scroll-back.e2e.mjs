// Going back to a lecture lands on the same section at the same scroll position (phone size).
// Sections scroll inside .slide, which the browser does not restore when it reloads the page on Back.
import assert from 'node:assert/strict';
const {chromium}=await import(process.env.PLAYWRIGHT_PATH||'playwright');
const root=process.env.POCUS_URL||'http://127.0.0.1:8080';
// No back-forward cache, as when a phone has dropped the page: Back reloads it.
const browser=await chromium.launch({headless:true,args:['--disable-features=BackForwardCache']});
const active=page=>page.evaluate(()=>{const s=document.querySelector('.slide.active');return {i:[...document.querySelectorAll('.slide')].indexOf(s),top:Math.round(s.scrollTop)};});
try {
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 for(const slug of ['basics','cardiac','cases']){
  for(const how of ['browser Back','history.back()']){
   await page.goto(`${root}/pocus/${slug}/`,{waitUntil:'load'});
   // A section with a same-tab link to another page and room to scroll.
   const pick=await page.evaluate(()=>{const slides=[...document.querySelectorAll('.slide')];for(let i=slides.length-1;i>=0;i--){window.go(i);const s=slides[i],a=[...s.querySelectorAll('a[href]')].find(a=>/^\.\.\/[^#]+$/.test(a.getAttribute('href'))&&a.target!=='_blank'&&a.getAttribute('href')!=='../'&&a.getClientRects().length);if(a&&s.scrollHeight-s.clientHeight>400){a.id||='scroll-back-link';return {i,link:a.id};}}return null;});
   assert.ok(pick,`${slug}: a scrollable section with a link`);
   await page.evaluate(()=>{document.querySelector('.slide.active').scrollTop=350;});
   await page.waitForTimeout(150);
   const before=await active(page);
   assert.equal(before.top,350,`${slug} scrolled`);
   await Promise.all([page.waitForNavigation({waitUntil:'load'}),page.evaluate(id=>document.getElementById(id).click(),pick.link)]);
   // Forward navigation opens at the top.
   const away=await page.evaluate(()=>{const s=document.querySelector('.slide.active');return s?s.scrollTop:scrollY;});
   assert.equal(away,0,`${slug}: the opened page starts at the top`);
   if(how==='browser Back')await page.goBack({waitUntil:'load'});
   else await Promise.all([page.waitForNavigation({waitUntil:'load'}),page.evaluate(()=>history.back())]);
   await page.waitForFunction(want=>Math.round(document.querySelector('.slide.active')?.scrollTop||0)===want,before.top,{timeout:3000}).catch(()=>{});
   assert.deepEqual(await active(page),before,`${slug}: ${how} restores section ${before.i+1} at ${before.top}px`);
   // Moving to another section still opens it at the top, and coming back by Prev does too (a deck, not history).
   await page.evaluate(i=>window.go(i-1),before.i);
   assert.equal((await active(page)).top,0,`${slug}: previous section opens at the top`);
   await page.evaluate(i=>window.go(i),before.i);
   assert.equal((await active(page)).top,0,`${slug}: section reopened by Next starts at the top`);
  }
 }
 assert.deepEqual(errors,[],'no page errors');
 console.log('scroll-back e2e passed');
} finally {await browser.close();}
