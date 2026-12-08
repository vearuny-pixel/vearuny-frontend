const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {JSDOM,VirtualConsole}=require('jsdom');
const catalog=Object.assign({},...['plans','packages','addons'].map(k=>JSON.parse(fs.readFileSync(`evidence/integration-${k}.json`))));
const tick=()=>new Promise(resolve=>setTimeout(resolve,15));
test('maintained checkout source has no pickup controls or customer-facing pickup text',()=>{
 const source=['site/index.html','site/js/checkout.js','site/js/api.js','site/lang-en.js','site/lang-kh.js','site/style.css'].map(file=>fs.readFileSync(file,'utf8')).join('\n');
 assert.doesNotMatch(source,/pickup|មកយក/i);
});
async function page({failCatalog=false,failOrder=false,delayOrder=false,saved}={}) {
 const errors=[],calls=[];
 const dom=new JSDOM(fs.readFileSync('site/index.html','utf8'),{url:'http://localhost:4173',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:new VirtualConsole().on('error',(...args)=>errors.push(args.join(' ')))});
 await tick();const w=dom.window;
 w.eval=code=>vm.runInContext(code,dom.getInternalVMContext());
 w.HTMLElement.prototype.scrollIntoView=function(){};
 w.AbortController=AbortController;w.TextEncoder=TextEncoder;
 w.Image=class {set src(value){this.url=value;setTimeout(()=>this.onload?.(),0)}};
 let release;
 const gate=new Promise(r=>release=r);
 let failures=failOrder?1:0;
 const send=data=>({ok:true,status:200,json:async()=>data,headers:{get:()=>String(failOrder)}});
 w.fetch=async(url,options)=>{
  calls.push({url,options});const key=url.split('/').pop();
  if(['plans','packages','addons'].includes(key)){if(failCatalog)throw Error('offline');return send({status:'OK',[key]:catalog[key]})}
  if(key==='customers')return send({status:'OK',customer:{id:777}});
  if(key==='quote') {const body=JSON.parse(options.body);const special=['Ta Khmao','តាខ្មៅ'].includes(body.district)||['Kamboul','កំបូល'].includes(body.commune);return send({status:'OK',quote:{meal_plan_id:1,plan_code:'WEEKLY',currency:'USD',base_amount:'91.23',discount_amount:'7.89',discount_rule:'new_subscriber',discount_percentage:8,addon_total:'12.34',delivery_fee:special?'2.00':'0.00',total_amount:special?'97.68':'95.68',items:body.items.map(i=>({package_id:i.package_id,package_code:'F',package_name:'High-Protein Salad',quantity:i.quantity,base_amount:'91.23',addon_amount:'12.34',total_amount:'95.68',addons:[{id:1,name:'x2 Egg',billable_meal_count:5,total_amount:'12.34'}]}))}});}
  if(key==='orders'){
   if(delayOrder)await gate;
   if(failures-- >0)throw Error('lost response');
   const body=JSON.parse(options.body);
   return send({status:'OK',order:{...body,order_code:'VRN-DOM-777',base_amount:'91.23',discount_amount:'7.89',discount_rule:'new_subscriber',discount_percentage:8,addon_total:'12.34',delivery_fee:'0.00',total_amount:'95.68',currency:'USD',payment_status:'unpaid'},customer:{name:'<img src=x onerror=alert(1)>',phone:'TEST'},plan:{code:'MONTHLY'},items:body.items.map(i=>({...i,package_code:'F',base_amount:'91.23',addons:[{name:'x2 Egg',total_amount:'12.34'}]}))});
  }
  throw Error('Forbidden route '+url);
 };
 w.QRCode=function(node,options){node.dataset.qr=options.text};w.QRCode.CorrectLevel={H:1,L:1};
 if(saved)w.sessionStorage.setItem('vearuny.checkout.v1',saved);
 for(const file of ['lang-en.js','lang-kh.js','nutrition.js','js/nutrition-fallback.js','js/api.js','js/checkout.js'])w.eval(fs.readFileSync('site/'+file,'utf8'));
 w.document.dispatchEvent(new w.Event('DOMContentLoaded'));await tick();await new Promise(resolve=>setTimeout(resolve,320));
 const get=id=>w.document.getElementById(id);
 const change=(id,value)=>{get(id).value=value;get(id).dispatchEvent(new w.Event('change',{bubbles:true}))};
 const submit=()=>get('meal-order-form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
 const fill=()=>{change('customer_name','DISPOSABLE DOM');change('phone','TEST-DOM');change('subscriber_type','new');const district=get('district');change('district',district.options[1].value);change('commune',get('commune').options[1].value);change('address','Test DOM address');};
 return {dom,w,get,change,submit,fill,calls,errors,release};
}
test('actual HTML initializes Khmer catalog; language switch requires geography reselection',async()=>{
 const p=await page();try{
 p.fill();await new Promise(resolve=>setTimeout(resolve,350));assert.deepEqual(p.errors,[]);assert.equal(p.get('generate-ticket-btn').disabled,false);assert.equal(p.w.document.querySelector('input[name=method]'),null);assert.equal(p.get('pickup-fields'),null);assert.doesNotMatch(p.w.document.body.textContent,/pickup|មកយក/i);assert.equal(p.w.document.documentElement.lang,'km');
 assert.equal(p.w.document.querySelectorAll('.addon-checkbox').length,4);assert.equal(p.get('discount-row').style.display,'flex');assert.match(p.get('summary-breakdown').textContent,/F/);
 assert.equal(p.get('district').parentElement.classList.contains('hidden'),false);assert.equal(p.get('commune').parentElement.classList.contains('hidden'),false);assert.equal(p.get('address').parentElement.classList.contains('hidden'),false);assert.equal(p.get('address').required,true);const quoteCalls=p.calls.filter(c=>c.url.endsWith('/quote'));assert.ok(quoteCalls.length>0);assert.ok(quoteCalls.every(c=>JSON.parse(c.options.body).fulfillment_method==='delivery'));assert.equal(p.get('district').required,true);assert.equal(p.get('commune').required,true);assert.equal(p.get('address').required,true);assert.equal(p.get('summary-total-cost').textContent,'$95.68');
 const district=p.get('district').options[1].value;p.change('district',district);p.change('commune',p.get('commune').options[1].value);
 p.w.eval("setLanguage('en')");assert.equal(p.get('district').value,'');assert.equal(p.get('commune').value,'');assert.equal(p.w.document.documentElement.lang,'en');assert.match(p.get('package-buttons').textContent,/\$17.00/);
 await tick();p.w.eval('openNutritionModal()');assert.equal(p.get('nutrition-modal').classList.contains('hidden'),false);assert.ok(p.get('nutrition-content').textContent.length>100);assert.match(p.get('menu-image').src,/assets\/menus/);
 }finally{p.dom.window.close()}
});
test('DOM mixed sets, per-item add-ons, pending lock, double click, escaped authoritative receipt and QR',async()=>{
 const p=await page({delayOrder:true});try{
 p.fill();p.w.eval("setLanguage('en')");p.fill();p.change('quantity','2');p.w.eval('handleQuantityChange()');p.get('diff_packages_check').checked=true;p.w.eval('handleDiffCheck()');
 const extra=p.w.document.querySelector('.additional-pkg-select');extra.value='F';extra.dispatchEvent(new p.w.Event('change'));
 p.w.document.querySelectorAll('.addon-checkbox')[0].click();await tick();p.w.document.querySelectorAll('.addon-checkbox')[7].click();
 p.change('nutrition_notes','NO REAL FOOD');await new Promise(r=>setTimeout(r,350));p.submit();p.submit();await tick();assert.equal(p.get('generate-ticket-btn').disabled,true);assert.match(p.get('generate-ticket-btn').textContent,/Submitting/);assert.equal(p.get('customer_name').disabled,true);
 p.release();await tick();await tick();const orderCalls=p.calls.filter(c=>c.url.endsWith('/orders'));assert.equal(orderCalls.length,1);
 const order=JSON.parse(orderCalls[0].options.body);assert.equal(order.items.length,2);assert.deepEqual(order.items.map(i=>i.addons),[[{id:1}],[{id:4}]]);assert.equal(order.fulfillment_method,'delivery');assert.ok(order.district);assert.ok(order.commune);assert.equal(order.address,'Test DOM address');
 assert.equal(p.get('ticket-modal').classList.contains('hidden'),false);assert.match(p.get('ticket-card').textContent,/95.68 USD/);assert.match(p.get('ticket-card').textContent,/VRN-DOM-777/);assert.equal(p.get('ticket-card').querySelector('[onerror]'),null);
 assert.equal(p.w.document.querySelectorAll('#qrcode-usd').length,1);assert.equal(p.get('qrcode-usd').dataset.qr,'https://link.payway.com.kh/Ji386167m');assert.match(p.get('order-qr-code').dataset.qr,/VRN-DOM-777/);
 p.w.eval("setLanguage('kh')");assert.match(p.get('ticket-card').textContent,/សរុប/);assert.match(p.get('ticket-card').textContent,/95.68 USD/);assert.equal(p.get('generate-ticket-btn').disabled,true);
 p.get('new-order-btn').click();p.fill();await new Promise(resolve=>setTimeout(resolve,350));assert.equal(p.get('generate-ticket-btn').disabled,false);assert.equal(p.get('customer_name').disabled,false);
 assert.deepEqual(p.errors,[]);
 }finally{p.dom.window.close()}
});
test('DOM network failure enables retry; reload preserves key and frozen order despite empty form',async()=>{
 const p=await page({failOrder:true});let saved,first;
 try{p.fill();await new Promise(resolve=>setTimeout(resolve,350));p.submit();await tick();await tick();assert.equal(p.get('generate-ticket-btn').disabled,false);assert.equal(p.get('customer_name').disabled,true);saved=p.w.sessionStorage.getItem('vearuny.checkout.v1');first=p.calls.find(c=>c.url.endsWith('/orders'));assert.ok(first)}finally{p.dom.window.close()}
 const q=await page({saved});try{
 assert.equal(q.get('customer_name').value,'DISPOSABLE DOM');q.submit();await tick();await tick();const retry=q.calls.find(c=>c.url.endsWith('/orders'));assert.equal(retry.options.body,first.options.body);assert.equal(retry.options.headers['Idempotency-Key'],first.options.headers['Idempotency-Key']);assert.equal(q.calls.some(c=>c.url.endsWith('/customers')),false);assert.match(q.get('ticket-card').textContent,/VRN-DOM-777/);
 }finally{q.dom.window.close()}
});
test('DOM unavailable catalog fails closed and offers retry',async()=>{
 const p=await page({failCatalog:true});try{assert.equal(p.get('generate-ticket-btn').disabled,true);assert.equal(p.get('catalog-retry-btn').hidden,false);assert.ok(p.get('checkout-status').textContent.length>10);assert.equal(p.calls.some(c=>c.options.method==='POST'),false)}finally{p.dom.window.close()}
});

test('Phase 5H: delivery time and mixed extra packages survive language and quantity changes',async()=>{
 const p=await page();try{
 p.change('time_slot','3:00 PM - 5:00 PM');p.w.eval("setLanguage('en')");assert.equal(p.get('time_slot').value,'3:00 PM - 5:00 PM');
 p.change('quantity','2');p.get('diff_packages_check').checked=true;p.w.eval('handleDiffCheck()');p.w.document.querySelector('.additional-pkg-select').value='F';
 p.change('quantity','3');p.w.eval('handleQuantityChange()');assert.equal(p.w.document.querySelector('.additional-pkg-select').value,'F');
 }finally{p.dom.window.close()}
});
test('Phase 5H: language switch after quote makes no new quote/catalog requests; typing preserves addon node',async()=>{
 const p=await page();try{
 const before=p.calls.length,node=p.w.document.querySelector('.addon-checkbox');p.w.eval("setLanguage('en')");await new Promise(r=>setTimeout(r,350));assert.equal(p.calls.length,before);
 const translated=p.w.document.querySelector('.addon-checkbox');p.get('customer_name').value='Typing';p.get('customer_name').dispatchEvent(new p.w.Event('input',{bubbles:true}));assert.equal(p.w.document.querySelector('.addon-checkbox'),translated);assert.notEqual(node,translated);
 }finally{p.dom.window.close()}
});
test('Phase 5H: stale quote during debounce cannot overwrite changed selections; failure remains visible',async()=>{
 const p=await page();try{p.fill();
 const original=p.w.fetch;let release;const gate=new Promise(r=>release=r);
 p.w.fetch=async(url,options)=>{if(url.endsWith('/quote'))await gate;return original(url,options)};
 // Client captured fetch at construction; swap through its public quote method.
 p.w.eval('window.originalQuote=checkoutClient.quote.bind(checkoutClient);checkoutClient.quote=async()=>new Promise(resolve=>window.releaseStale=resolve)');
 p.change('package','B');await new Promise(r=>setTimeout(r,280));p.change('package','C');
 p.w.releaseStale({base_amount:'999.00',addon_total:'0.00',discount_amount:'0.00',discount_percentage:0,delivery_fee:'0.00',total_amount:'999.00',items:[]});await tick();assert.notEqual(p.get('summary-total-cost').textContent,'$999.00');
 p.w.eval('checkoutClient.quote=async()=>{throw Error("offline")}');await new Promise(r=>setTimeout(r,350));assert.equal(p.get('quote-retry-btn').hidden,false);assert.ok(p.get('quote-state').textContent.length>10);assert.equal(p.get('summary-total-cost').textContent,'—');assert.equal(p.get('generate-ticket-btn').disabled,true);
 p.w.eval('checkoutClient.quote=window.originalQuote');p.get('quote-retry-btn').click();await new Promise(r=>setTimeout(r,350));assert.equal(p.get('generate-ticket-btn').disabled,false);
 }finally{p.dom.window.close()}
});
test('Phase 5H: exact receipt reopens without POST; reset clears completed selections and language keeps QR controls',async()=>{
 const p=await page();try{
 p.fill();p.change('quantity','2');p.w.eval('handleQuantityChange()');p.w.document.querySelector('.addon-checkbox').click();await new Promise(r=>setTimeout(r,350));p.submit();await tick();await tick();
 p.get('close-ticket-modal-btn').click();assert.equal(p.get('receipt-open-btn').disabled,false);const posts=p.calls.filter(x=>x.url.endsWith('/orders')).length;
 p.get('receipt-open-btn').click();assert.equal(p.get('ticket-modal').classList.contains('hidden'),false);assert.equal(p.calls.filter(x=>x.url.endsWith('/orders')).length,posts);
 p.w.eval("setLanguage('en')");p.w.document.querySelector('[data-currency=khr]').click();assert.equal(p.get('qrcode-usd').hidden,true);assert.equal(p.get('qrcode-khr').hidden,false);assert.equal(p.get('payway-link').href,'https://link.payway.com.kh/ra386168n');assert.equal(p.w.document.querySelector('.receipt-more').open,false);
 p.get('close-ticket-modal-btn').click();p.get('new-order-btn').click();assert.equal(p.get('quantity').value,'1');assert.equal(p.w.document.querySelectorAll('.addon-checkbox:checked').length,0);assert.equal(p.get('customer_name').value,'');assert.equal(p.get('ticket-card').textContent,'');assert.equal(p.w.sessionStorage.getItem('vearuny.checkout.v1'),null);
 }finally{p.dom.window.close()}
});

test('changing to a special location refreshes the quote and total',async()=>{
 const p=await page();try {
 p.w.eval("setLanguage('en')");p.fill();await new Promise(r=>setTimeout(r,350));
 p.change('district','Por Senchey');p.change('commune','Kamboul');await new Promise(r=>setTimeout(r,350));
 assert.equal(p.get('summary-delivery-cost').textContent,'$2.00');assert.equal(p.get('summary-total-cost').textContent,'$97.68');
 const calls=p.calls.filter(c=>c.url.endsWith('/quote'));assert.equal(JSON.parse(calls.at(-1).options.body).commune,'Kamboul');
 }finally{p.dom.window.close()}
});

test('unsupported API locations map to clear bilingual errors without exposing server text',async()=>{
 const p=await page();try {
 p.w.eval("setLanguage('en')");assert.match(p.w.eval("customerError({status:400,message:'Unsupported delivery district'})"),/supported district and commune/);
 assert.doesNotMatch(p.w.eval("customerError({status:400,message:'private server detail'})"),/private/);
 p.w.eval("setLanguage('kh')");assert.match(p.w.eval("customerError({status:400,message:'Unsupported delivery commune for district'})"),/សង្កាត់/);
 }finally{p.dom.window.close()}
});

test('delivery and contact controls retain accessible labels in both languages',async()=>{
 const p=await page();try{
  for(const language of ['en','kh']) {
   p.w.eval(`setLanguage('${language}')`);
   for(const id of ['district','commune','address']) {
    const label=[...p.w.document.querySelectorAll('label')].find(el=>el.htmlFor===id);
    assert.ok(label?.textContent.trim(),`${language}: ${id} has a visible label`);
   }
   for(const id of ['customer_name','phone'])assert.ok(p.get(id).getAttribute('aria-label')?.trim(),`${language}: ${id} has an accessible label`);
  }
 }finally{p.dom.window.close()}
});
