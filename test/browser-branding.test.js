const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
test('order pages and install icons use the Finance brand',()=>{
  for(const [file,title] of [['site/index.html','Vearuny Order | Meal Subscriptions'],['site/privacy/index.html','Vearuny Order | Privacy Policy']]){
    const html=fs.readFileSync(file,'utf8');
    assert.ok(html.includes(`<title>${title}</title>`));
    assert.match(html,/rel="icon"[^>]*vearuny-icon\.svg/);
    assert.match(html,/rel="apple-touch-icon"[^>]*icon-192\.png/);
  }
  const manifest=JSON.parse(fs.readFileSync('site/manifest.json'));
  for(const icon of manifest.icons){
    const png=fs.readFileSync(`site/${icon.src}`);
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`,icon.sizes);
  }
});
