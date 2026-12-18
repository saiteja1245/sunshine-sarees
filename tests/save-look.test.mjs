import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync('dist/client/portrait.js','utf8');
const saveCode=source.slice(source.indexOf('function bindSave(sheet)'),source.indexOf('function mount('));
const result={id:'123',url:'blob:local-look',blob:new Blob([new Uint8Array([255,216,255,32,255,217])],{type:'image/jpeg'})};
function setup(navigator){
  // Keep fetch unavailable. Saving a second time must work entirely offline.
  const bind=vm.runInNewContext(saveCode+'\nbindSave',{navigator,File});
  const node=()=>({removeAttribute(key){delete this[key];}});
  const nodes={'img':node(),'a':node(),'.sun-close-save':node(),'.sun-share-file':node(),'[role=status]':node()};
  const sheet={querySelector:key=>nodes[key],showModal(){this.open=true;},close(){this.open=false;this.onclose();}};
  const save=bind(sheet);
  save(result);
  return {save,sheet,preview:nodes.img,link:nodes.a,share:nodes['.sun-share-file'],status:nodes['[role=status]'],close:nodes['.sun-close-save']};
}
test('download uses the original local photo, including after close and reopen',()=>{
  for(const nav of [{},{share(){},canShare(){return false;}},{share(){},canShare(){throw Error();}}]){
    const {save,sheet,preview,link,share,status,close}=setup(nav);
    assert.equal(share.hidden,true);
    assert.equal(sheet.open,true);
    assert.equal(preview.src,result.url);
    assert.equal(link.download,'Sunshine-Sarees-123.jpg');
    assert.equal(link.href,result.url);
    link.onclick();
    assert.match(status.textContent,/press and hold/);
    close.onclick();
    assert.equal(sheet.open,false);
    assert.equal(preview.src,undefined);
    assert.equal(link.href,undefined);
    save(result);
    assert.equal(link.href,result.url);
  }
});
test('file sharing is explicit, preserves the JPEG and leaves download available on cancellation',async()=>{
  let shared;
  const {share,link,status}=setup({
    canShare:({files})=>files.length===1&&files[0].type==='image/jpeg',
    share:async({files})=>{shared=files[0];throw new DOMException('Cancelled','AbortError');}
  });
  assert.equal(share.hidden,false);
  assert.equal(shared,undefined);
  await share.onclick();
  assert.equal(shared.name,link.download);
  assert.deepEqual(await shared.arrayBuffer(),await result.blob.arrayBuffer());
  assert.match(status.textContent,/cancelled/i);
  assert.equal(link.href,result.url);
});
