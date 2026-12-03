(function(){
'use strict';
var RPC='https://solana-rpc.publicnode.com';
var $=function(id){return document.getElementById(id)};
var fmt=function(n){return typeof n==='number'?n.toLocaleString('en-US'):n};

/* ---------- tabs ---------- */
var tabs=[].slice.call(document.querySelectorAll('[data-tab]'));
var panes=[].slice.call(document.querySelectorAll('[data-pane]'));
function route(){
  var h=(location.hash||'#overview').slice(1);
  if(!panes.some(function(p){return p.dataset.pane===h}))h='overview';
  panes.forEach(function(p){p.hidden=p.dataset.pane!==h});
  tabs.forEach(function(t){var on=t.dataset.tab===h;t.setAttribute('aria-selected',on);if(on&&t.scrollIntoView)t.scrollIntoView({inline:'center',block:'nearest'})});
  window.scrollTo(0,0);
}
window.addEventListener('hashchange',route);route();

/* ---------- rpc ---------- */
var rid=0;
function rpc(method,params){
  return fetch(RPC,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:++rid,method:method,params:params||[]})})
  .then(function(r){if(r.status===429)throw new Error('The public node is rate-limiting requests. Wait a few seconds and try again.');if(!r.ok)throw new Error('RPC returned HTTP '+r.status);return r.json()})
  .then(function(j){if(j.error){var e=new Error(j.error.message||'RPC error');e.code=j.error.code;throw e}return j.result});
}

/* ---------- network ---------- */
var verLoaded=false;
function poll(){
  Promise.all([
    rpc('getEpochInfo',[{commitment:'finalized'}]),
    rpc('getRecentPerformanceSamples',[1]).catch(function(){return null}),
    verLoaded?Promise.resolve(null):rpc('getVersion').catch(function(){return null})
  ]).then(function(a){
    var e=a[0],s=a[1]&&a[1][0],v=a[2];
    $('h-slot').textContent=fmt(e.absoluteSlot);$('h-epoch').textContent=fmt(e.epoch);
    $('n-slot').textContent=fmt(e.absoluteSlot);$('n-height').textContent=fmt(e.blockHeight);$('n-epoch').textContent=fmt(e.epoch);
    var pct=e.slotIndex/e.slotsInEpoch*100;
    $('n-pct').textContent=pct.toFixed(1)+'%';$('n-bar').style.width=pct+'%';
    var left=e.slotsInEpoch-e.slotIndex,secs=left*0.4,d=Math.floor(secs/86400),h=Math.floor(secs%86400/3600);
    $('n-eta').textContent=fmt(left)+' slots left in this epoch, roughly '+(d?d+' d ':'')+h+' h at 400 ms a slot.';
    if(s){
      var all=s.numTransactions/s.samplePeriodSecs,nv=s.numNonVoteTransactions/s.samplePeriodSecs;
      $('n-tps-all').textContent=fmt(Math.round(all));$('n-tps-nv').textContent=fmt(Math.round(nv));$('h-tps').textContent=fmt(Math.round(nv));
      $('n-samp').textContent=fmt(s.numSlots);
    }
    if(v){verLoaded=true;$('n-ver').textContent=v['solana-core']||'–'}
    $('n-upd').textContent=new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'});
  }).catch(function(){});
}
poll();setInterval(function(){if(!document.hidden)poll()},8000);

/* ---------- base58 ---------- */
// block hashes come back from RPC already encoded; nothing to decode here

/* ---------- verifier ---------- */
function cu16(a,o){var v=0,sh=0,n=0;for(;;){var x=a[o+n];if(x===undefined)throw new Error('truncated');v|=(x&127)<<sh;n++;if(!(x&128))break;sh+=7}return[v,n]}
function b64(s){var bin=atob(s),u=new Uint8Array(bin.length);for(var i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return u}

// returns {ver, items:[{pk,sig,msg}]} or null when the layout is not one we parse
function parseTx(a){
  var first=a[0],items=[],i;
  if(first===0x81){ // v1: message first, signatures last
    var ns=a[1];if(!ns||a.length<42+32*ns+64*ns)return null;
    var end=a.length-64*ns,msg=a.subarray(0,end);
    for(i=0;i<ns;i++)items.push({pk:a.subarray(42+32*i,74+32*i),sig:a.subarray(end+64*i,end+64*i+64),msg:msg});
    return{ver:'v1',items:items};
  }
  var c=cu16(a,0),n=c[0],o=c[1];
  var sigs=[];for(i=0;i<n;i++){sigs.push(a.subarray(o,o+64));o+=64}
  var msg2=a.subarray(o),p=0,ver='legacy';
  if(msg2[0]&0x80){if(msg2[0]!==0x80)return null;ver='v0';p=1}
  if(msg2[p]!==n)return null; // header must agree with signature count
  p+=3;var k=cu16(msg2,p);p+=k[1];
  if(k[0]<n)return null;
  for(i=0;i<n;i++)items.push({pk:msg2.subarray(p+32*i,p+32*i+32),sig:sigs[i],msg:msg2});
  return{ver:ver,items:items};
}

var busy=false;
function status(t,err){var s=$('v-status');s.textContent=t;s.className='status'+(err?' err':'')}
function ed25519Ok(){return crypto&&crypto.subtle?crypto.subtle.importKey('raw',new Uint8Array(32).fill(0),{name:'Ed25519'},false,['verify']).then(function(){return true},function(e){return e&&e.name==='DataError'?true:false}):Promise.resolve(false)}

function verifyBlock(slot){
  if(busy)return;busy=true;
  ['v-latest'].forEach(function(id){$(id).disabled=true});
  var t0;
  ed25519Ok().then(function(ok){
    if(!ok)throw new Error('This browser does not support Ed25519 in Web Crypto. Try a current Chrome, Edge, Safari or Firefox.');
    var p=slot?Promise.resolve(slot):rpc('getSlot',[{commitment:'finalized'}]).then(function(s){return s-2});
    return p;
  }).then(function(s){
    slot=s;status('Fetching block '+fmt(s)+' ...');
    return rpc('getBlock',[s,{encoding:'base64',transactionDetails:'full',maxSupportedTransactionVersion:1,rewards:false,commitment:'finalized'}]);
  }).then(function(b){
    if(!b)throw new Error('No block at slot '+fmt(slot)+'. The leader may have skipped it, or the node has pruned it.');
    var txs=b.transactions,todo=[],ver={legacy:0,v0:0,v1:0,other:0},failedChain=0,skipped=0;
    for(var i=0;i<txs.length;i++){
      var raw=b64(txs[i].transaction[0]),pt=null;
      try{pt=parseTx(raw)}catch(e){pt=null}
      if(txs[i].meta&&txs[i].meta.err)failedChain++;
      if(!pt){ver.other++;skipped++;continue}
      ver[pt.ver]++;for(var j=0;j<pt.items.length;j++)todo.push(pt.items[j]);
    }
    status('Verifying '+fmt(todo.length)+' signatures ...');
    var sq=$('squares');sq.textContent='';
    var MAX=2400,cells=[];
    var frag=document.createDocumentFragment();
    for(var q=0;q<Math.min(todo.length,MAX);q++){var el=document.createElement('i');cells.push(el);frag.appendChild(el)}
    sq.appendChild(frag);$('v-result').hidden=false;
    $('f-slot').textContent=fmt(slot);$('f-hash').textContent=b.blockhash;$('f-prev').textContent=b.previousBlockhash;
    $('f-time').textContent=b.blockTime?new Date(b.blockTime*1000).toLocaleString():'not reported';
    $('f-ver').textContent=['legacy '+ver.legacy,'v0 '+ver.v0,'v1 '+ver.v1].concat(ver.other?['not parsed '+ver.other]:[]).join('  ·  ');
    $('f-err').textContent=fmt(failedChain)+' of '+fmt(txs.length)+' (signatures still valid; the program rejected them)';
    $('r-tx').textContent=fmt(txs.length);
    t0=performance.now();
    var good=0,bad=0,cache={};
    function keyFor(pk){var k=pk.join(',');return cache[k]||(cache[k]=crypto.subtle.importKey('raw',pk,{name:'Ed25519'},false,['verify']))}
    var idx=0,BATCH=64;
    function step(){
      if(idx>=todo.length)return Promise.resolve();
      var chunk=todo.slice(idx,idx+BATCH),base=idx;idx+=BATCH;
      return Promise.all(chunk.map(function(it){
        return keyFor(it.pk).then(function(k){return crypto.subtle.verify({name:'Ed25519'},k,it.sig,it.msg)}).catch(function(){return false});
      })).then(function(rs){
        rs.forEach(function(r,n){if(r)good++;else bad++;var c=cells[base+n];if(c)c.className=r?'ok':'bad'});
        $('r-sigs').textContent=fmt(good+bad);$('r-bad').textContent=fmt(bad);
        return step();
      });
    }
    return step().then(function(){
      var ms=Math.round(performance.now()-t0);
      $('r-sigs').textContent=fmt(good+bad);$('r-bad').textContent=fmt(bad);$('r-ms').textContent=ms+' ms';
      $('r-cap').textContent=(todo.length>MAX?'Showing the first '+fmt(MAX)+' of '+fmt(todo.length)+' signatures. ':'')+'Filled squares passed Ed25519 verification against the signer\'s key.'+(skipped?' '+skipped+' transaction(s) were in a layout this page does not parse and were not counted.':'');
      status(bad?bad+' signature(s) failed.':'Done. All '+fmt(good)+' signatures in slot '+fmt(slot)+' are valid.');
    });
  }).catch(function(e){status(e.message||String(e),true)})
  .then(function(){busy=false;$('v-latest').disabled=false});
}
$('v-latest').addEventListener('click',function(){verifyBlock(null)});
$('v-form').addEventListener('submit',function(e){e.preventDefault();var v=$('v-slot').value.replace(/[^0-9]/g,'');if(!v){status('Enter a slot number.',true);return}verifyBlock(parseInt(v,10))});

/* ---------- halftone dots ---------- */
var cv=$('dots'),cx=cv.getContext('2d'),W=0,H=0,dpr=1,mx=-999,my=-999,reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
function size(){dpr=Math.min(devicePixelRatio||1,2);W=innerWidth;H=innerHeight;cv.width=W*dpr;cv.height=H*dpr;cx.setTransform(dpr,0,0,dpr,0,0);draw(performance.now())}
addEventListener('resize',size);
addEventListener('pointermove',function(e){mx=e.clientX;my=e.clientY});
var SP=16;
function draw(ms){
  var t=reduce?0:ms/1000;cx.clearRect(0,0,W,H);
  cx.fillStyle='#ff4aa8';
  var rows=Math.ceil(H/SP*1.2)+2,cols=Math.ceil(W/SP)+2;
  for(var r=0;r<rows;r++){
    var y=r*SP*0.866;if(y>H+SP)break;
    for(var c=0;c<cols;c++){
      var x=c*SP+(r%2?SP/2:0);
      var fade=Math.max(0,1-y/(H*0.95));fade=fade*fade;
      var w=0.5+0.5*Math.sin(x*0.009+t*0.5)*Math.cos(y*0.011-t*0.35);
      var dx=x-mx,dy=y-my,near=Math.exp(-(dx*dx+dy*dy)/9000);
      var v=(w*0.85+near*0.9)*fade;
      var rad=v*SP*0.46;
      if(rad<0.35)continue;
      cx.globalAlpha=Math.min(1,0.25+v*0.9);
      cx.beginPath();cx.arc(x,y,rad,0,6.2832);cx.fill();
    }
  }
  cx.globalAlpha=1;
}
size();
if(!reduce){(function loop(ms){draw(ms);requestAnimationFrame(loop)})(0)}
})();
