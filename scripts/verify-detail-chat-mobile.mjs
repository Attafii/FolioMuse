import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_TEST_MODULE?pathToFileURL(process.env.PLAYWRIGHT_TEST_MODULE).href:'@playwright/test')
const base=process.env.FOLIOMUSE_FIXTURE_URL
const id=process.env.FOLIOMUSE_CACHED_DETAIL_ID
if(!base||!/^http:\/\/127\.0\.0\.1:\d{4,5}$/.test(base)||!id||!/^[-a-z0-9]+$/i.test(id))throw Error('Explicit loopback fixture and cached detail ID required')
const canonical='https://foliomuse.attafii.dev/gallery/'+encodeURIComponent(id)
for(const engine of [chromium,webkit]){
 const browser=await engine.launch()
 try{
  for(const width of [320,390])for(const theme of ['light','dark']){
   const ctx=await browser.newContext({viewport:{width,height:width===320?640:844},isMobile:true,hasTouch:true,colorScheme:theme,reducedMotion:'reduce'})
   const page=await ctx.newPage();const requests=[]
   await page.addInitScript(theme=>{
    localStorage.setItem('foliomuse-theme',theme)
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{if(window.__copyFail)throw Error('fixture blocked');window.__copied=value}}})
   },theme)
   await page.route('**/*',route=>{
    const u=new URL(route.request().url())
    if(u.origin!==base)return route.abort()
    if(u.pathname==='/api/chat'){
     requests.push(route.request().postDataJSON())
     return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({content:'Synthetic fixture answer: try another search.',portfolios:[]})})
    }
    // Telemetry is not needed for this UI test.
    if(u.pathname==='/api/events'||u.pathname.includes('telemetry'))return route.fulfill({status:200,body:'{}'})
    return route.continue()
   })
   await page.goto(base+'/gallery/'+id,{waitUntil:'load',timeout:60000})
   await page.getByTestId('portfolio-detail').waitFor({timeout:60000})
   assert.equal(await page.locator('html').evaluate(el=>el.classList.contains('dark')),theme==='dark')
   assert.equal(await page.getByRole('heading',{name:'Screenshot reference'}).count(),1)
   assert.equal(await page.getByText('Live preview',{exact:true}).count(),0)
   assert.equal(await page.getByText(/Saved desktop screenshot from|No desktop screenshot is available/).count(),1)
   await page.waitForFunction(()=>{const b=Array.from(document.querySelectorAll('button')).find(el=>el.getAttribute('aria-label')==='Copy link');return b&&Object.keys(b).some(k=>k.startsWith('__reactProps'))})
   const share=page.getByRole('button',{name:'Copy link'})
   const shareBox=await share.boundingBox();assert.ok(shareBox&&shareBox.width>=44&&shareBox.height>=44)
   await share.click()
   await page.getByRole('button',{name:'Link copied'}).waitFor()
   assert.equal(await page.evaluate(()=>window.__copied),canonical)
   await page.evaluate(()=>{window.__copyFail=true})
   await page.getByRole('button',{name:'Link copied'}).click()
   await page.getByLabel('Portfolio share link').waitFor()
   assert.equal(await page.getByLabel('Portfolio share link').inputValue(),canonical)
   const launch=page.getByRole('button',{name:'Open Foliobot assistant'})
   const nav=page.getByRole('navigation',{name:'Primary'})
   const navBox=await nav.boundingBox(),launchBox=await launch.boundingBox()
   assert.ok(launchBox&&navBox&&launchBox.y+launchBox.height<=navBox.y,'launcher overlaps mobile dock')
   await launch.click()
   const dialog=page.getByRole('dialog',{name:'Foliobot chat assistant'})
   await dialog.waitFor()
   const panel=await dialog.boundingBox(),viewport=page.viewportSize()
   const close=dialog.getByRole('button',{name:'Close chat'})
   assert.ok(panel&&viewport&&panel.x>=0&&panel.y>=0&&panel.x+panel.width<=viewport.width+0.5&&panel.y+panel.height<=navBox.y,'dialog clipped or covers dock')
   assert.equal(await close.evaluate(el=>document.activeElement===el),true)
   const consent=dialog.getByRole('checkbox'),input=dialog.getByRole('textbox',{name:/Ask about portfolios/}),send=dialog.getByRole('button',{name:'Send message'})
   assert.equal(await consent.isChecked(),false)
   for(const locator of [close,input,send]){const b=await locator.boundingBox();assert.ok(b&&b.height>=44&&b.x>=panel.x&&b.x+b.width<=panel.x+panel.width+0.5)}
   const labelBox=await dialog.locator('label').boundingBox();assert.ok(labelBox&&labelBox.height>=44&&labelBox.x>=panel.x&&labelBox.x+labelBox.width<=panel.x+panel.width+0.5)
   assert.equal(await send.isDisabled(),true)
   assert.equal(await dialog.getByText('Online',{exact:true}).count(),0)
   await input.fill('Find frontend portfolios');await send.click()
   await dialog.getByText('Synthetic fixture answer: try another search.').waitFor()
   assert.equal(requests[0].allowProvider,false)
   assert.equal(requests[0].intent,'search')
   await consent.check();await input.fill('How can I improve my portfolio?');await send.click()
   await page.waitForFunction(()=>document.querySelector('[role=log]')?.textContent?.includes('How can I improve'))
   assert.equal(requests[1].allowProvider,true)
   assert.equal(requests[1].intent,'advice')
   await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'})
   await launch.waitFor();await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Open Foliobot assistant')
   await ctx.close()
   console.log(JSON.stringify({browser:engine.name(),width,theme,detailAndChat:'pass'}))
  }
 }finally{await browser.close()}
}
