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
var rid=0,PUBLIC='https://solana-rpc.publicnode.com',useProxy=true;
function post(url,payload){
  return fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)}).then(function(r){
    if(r.status===429)throw new Error('Rate limited. Wait a few seconds and try again.');
    if(!r.ok)throw new Error('RPC returned HTTP '+r.status);return r.json()});
}
function rpc(method,params){
  var payload={jsonrpc:'2.0',id:++rid,method:method,params:params||[]};
  var p=useProxy?post('/api/rpc',payload).catch(function(e){
    if(/Rate limited/.test(e.message))throw e;useProxy=false;setTimeout(function(){useProxy=true},60000);return post(PUBLIC,payload)}):post(PUBLIC,payload);
  return p.then(function(j){if(j.error){var e=new Error(j.error.message||'RPC error');e.code=j.error.code;throw e}return j.result});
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
    var hs=$('h-slot');if(hs.textContent!==fmt(e.absoluteSlot)){hs.textContent=fmt(e.absoluteSlot);hs.classList.remove('tick');void hs.offsetWidth;hs.classList.add('tick')}$('h-epoch').textContent=fmt(e.epoch);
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
poll();setInterval(function(){if(!document.hidden)poll()},5000);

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
    var nk=a[41],keys=[];for(i=0;i<nk;i++)keys.push(a.subarray(42+32*i,74+32*i));
    return{ver:'v1',items:items,keys:keys,nsig:ns};
  }
  var c=cu16(a,0),n=c[0],o=c[1];
  var sigs=[];for(i=0;i<n;i++){sigs.push(a.subarray(o,o+64));o+=64}
  var msg2=a.subarray(o),p=0,ver='legacy';
  if(msg2[0]&0x80){if(msg2[0]!==0x80)return null;ver='v0';p=1}
  if(msg2[p]!==n)return null; // header must agree with signature count
  p+=3;var k=cu16(msg2,p);p+=k[1];
  if(k[0]<n)return null;
  var keys2=[];for(i=0;i<k[0];i++)keys2.push(msg2.subarray(p+32*i,p+32*i+32));
  for(i=0;i<n;i++)items.push({pk:msg2.subarray(p+32*i,p+32*i+32),sig:sigs[i],msg:msg2});
  return{ver:ver,items:items,keys:keys2,nsig:n};
}


var COIN={ca:'AgnAmtYN7pvGQ5mrNpjbkaXrN3huarXnimy61rDgpump',name:'Neon Client',ticker:'NEON'}; // verified on-chain 2026-12-03; Token-2022, created by 2Mcp
var sess={sigs:0,bad:0};
function bump(id,v){var e=$(id);e.textContent=fmt(v);e.classList.remove('tick');void e.offsetWidth;e.classList.add('tick')}
function ed25519Ok(){return crypto&&crypto.subtle?crypto.subtle.importKey('raw',new Uint8Array(32),{name:'Ed25519'},false,['verify']).then(function(){return true},function(e){return !!(e&&e.name==='DataError')}):Promise.resolve(false)}
var edCache=null;function edSupported(){return edCache||(edCache=ed25519Ok())}

var B58='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function b58(u){var n=0n;for(var i=0;i<u.length;i++)n=n*256n+BigInt(u[i]);var o='';while(n>0n){o=B58[Number(n%58n)]+o;n/=58n}for(var j=0;j<u.length&&u[j]===0;j++)o='1'+o;return o}
var PROGS={'11111111111111111111111111111111':'System','ComputeBudget111111111111111111111111111111':'ComputeBudget','Vote111111111111111111111111111111111111111':'Vote','TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA':'Token','TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb':'Token-2022','ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL':'AssocToken','JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4':'Jupiter v6','675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8':'Raydium AMM','whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc':'Orca Whirlpool','6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P':'pump.fun','MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr':'Memo'};
function topProgram(meta){
  var logs=(meta&&meta.logMessages)||[],seen=[];
  for(var i=0;i<logs.length;i++){var m=/^Program (\w+) invoke \[1\]$/.exec(logs[i]);if(m&&seen.indexOf(m[1])<0)seen.push(m[1])}
  var pick=seen.filter(function(x){return x!=='ComputeBudget111111111111111111111111111111'})[0]||seen[0];
  if(!pick)return{id:'',label:'unknown',vote:false};
  return{id:pick,label:PROGS[pick]||pick.slice(0,4)+'..'+pick.slice(-4),vote:pick==='Vote111111111111111111111111111111111111111'};
}
// fetch a finalized block and verify every signature; resolves with a result object
function checkBlock(slot){
  return edSupported().then(function(ok){
    if(!ok)throw new Error('This browser does not support Ed25519 in Web Crypto. Try a current Chrome, Edge, Safari or Firefox.');
    return slot?slot:rpc('getSlot',[{commitment:'finalized'}]).then(function(s){return s-2});
  }).then(function(s){
    slot=s;
    return rpc('getBlock',[s,{encoding:'base64',transactionDetails:'full',maxSupportedTransactionVersion:1,rewards:false,commitment:'finalized'}]);
  }).then(function(b){
    if(!b)throw new Error('No block at slot '+fmt(slot)+'. The leader may have skipped it, or the node has pruned it.');
    var txs=b.transactions,todo=[],ver={legacy:0,v0:0,v1:0,other:0},failedChain=0,rows=[];
    for(var i=0;i<txs.length;i++){
      var pt=null;try{pt=parseTx(b64(txs[i].transaction[0]))}catch(e){pt=null}
      if(txs[i].meta&&txs[i].meta.err)failedChain++;
      if(!pt){ver.other++;continue}
      ver[pt.ver]++;var st=todo.length;for(var j=0;j<pt.items.length;j++)todo.push(pt.items[j]);
      var pg=topProgram(txs[i].meta);
      rows.push({start:st,count:pt.items.length,sig:b58(pt.items[0].sig),payer:b58(pt.items[0].pk),ver:pt.ver,fee:txs[i].meta?txs[i].meta.fee:null,err:!!(txs[i].meta&&txs[i].meta.err),prog:pg.label,vote:pg.vote,cu:txs[i].meta&&txs[i].meta.computeUnitsConsumed||0});
    }
    var t0=performance.now(),cache={},results=new Array(todo.length);
    function keyFor(pk){var k=pk.join(',');return cache[k]||(cache[k]=crypto.subtle.importKey('raw',pk,{name:'Ed25519'},false,['verify']))}
    var idx=0,BATCH=64;
    function step(){
      if(idx>=todo.length)return Promise.resolve();
      var base=idx,chunk=todo.slice(idx,idx+BATCH);idx+=BATCH;
      return Promise.all(chunk.map(function(it){return keyFor(it.pk).then(function(k){return crypto.subtle.verify({name:'Ed25519'},k,it.sig,it.msg)}).catch(function(){return false})}))
        .then(function(rs){rs.forEach(function(r,n){results[base+n]=r});return step()});
    }
    return step().then(function(){
      var good=0;results.forEach(function(r){if(r)good++});
      var vt=0,fees=0,cus=0,pc={};rows.forEach(function(r){if(r.vote)vt++;fees+=r.fee||0;cus+=r.cu||0;pc[r.prog]=(pc[r.prog]||0)+1});
      var progs=Object.keys(pc).map(function(k){return[k,pc[k]]}).sort(function(a,b){return b[1]-a[1]});
      var stats={vote:vt,nonVote:rows.length-vt,fees:fees,cu:cus,progs:progs.slice(0,6)};
      rows.forEach(function(r){r.ok=true;for(var q=r.start;q<r.start+r.count;q++)if(!results[q])r.ok=false});
      return{slot:slot,block:b,tx:txs.length,ver:ver,failedChain:failedChain,rows:rows,stats:stats,results:results,good:good,bad:results.length-good,ms:Math.round(performance.now()-t0)};
    });
  });
}
function record(r){
  sess.sigs+=r.results.length;sess.bad+=r.bad;bump('h-sess',sess.sigs);bump('h-bad',sess.bad);
  var t=r.ver.legacy+r.ver.v0+r.ver.v1||1;
  $('mx-legacy').style.width=(r.ver.legacy/t*100)+'%';$('mx-v0').style.width=(r.ver.v0/t*100)+'%';$('mx-v1').style.width=(r.ver.v1/t*100)+'%';
  $('mt-legacy').textContent=fmt(r.ver.legacy);$('mt-v0').textContent=fmt(r.ver.v0);$('mt-v1').textContent=fmt(r.ver.v1);
  $('mt-slot').textContent='slot '+fmt(r.slot);
}

/* ---- verify tab ---- */
var busy=false,lastSlot=0;
function status(t,err){var s=$('v-status');s.textContent=t;s.className='status'+(err?' err':'')}
function verifyTab(slot){
  if(busy)return;busy=true;$('v-latest').disabled=true;status(slot?'Fetching block '+fmt(slot)+' ...':'Fetching the latest finalized block ...');
  checkBlock(slot).then(function(r){
    var MAX=2400,n=r.results.length,sq=$('squares');sq.textContent='';
    var frag=document.createDocumentFragment();
    for(var q=0;q<Math.min(n,MAX);q++){var el=document.createElement('i');el.className=r.results[q]?'ok':'bad';frag.appendChild(el)}
    sq.appendChild(frag);$('v-result').hidden=false;
    $('f-slot').textContent=fmt(r.slot);$('f-hash').textContent=r.block.blockhash;$('f-prev').textContent=r.block.previousBlockhash;
    $('f-time').textContent=r.block.blockTime?new Date(r.block.blockTime*1000).toLocaleString():'not reported';
    $('f-ver').textContent=['legacy '+r.ver.legacy,'v0 '+r.ver.v0,'v1 '+r.ver.v1].concat(r.ver.other?['not parsed '+r.ver.other]:[]).join('  \u00b7  ');
    $('f-err').textContent=fmt(r.failedChain)+' of '+fmt(r.tx)+' (signatures still valid; the program rejected them)';
    $('r-tx').textContent=fmt(r.tx);$('r-sigs').textContent=fmt(n);$('r-bad').textContent=fmt(r.bad);$('r-ms').textContent=r.ms+' ms';
    var sps=r.ms>0?Math.round(n/(r.ms/1000)):n*1000;$('r-sps').textContent=fmt(sps)+' /s';
    var st=r.stats;$('st-vote').textContent=fmt(st.vote)+' vote, '+fmt(st.nonVote)+' other';$('st-fee').textContent=(st.fees/1e9).toFixed(6)+' SOL ('+fmt(st.fees)+' lamports)';$('st-cu').textContent=fmt(st.cu)+' compute units';
    $('st-prog').textContent=st.progs.map(function(p){return p[0]+' '+p[1]}).join('  \u00b7  ')||'none';
    lastSlot=r.slot;
    $('r-cap').textContent=(n>MAX?'Showing the first '+fmt(MAX)+' of '+fmt(n)+' signatures. ':'')+'A full dot passed Ed25519 verification against the signer\'s key.'+(r.ver.other?' '+r.ver.other+' transaction(s) were in a layout this page does not parse and were not counted.':'');
    status(r.bad?r.bad+' signature(s) failed.':'Done. All '+fmt(r.good)+' signatures in slot '+fmt(r.slot)+' are valid.');
    record(r);
  }).catch(function(e){status(e.message||String(e),true)}).then(function(){busy=false;$('v-latest').disabled=false});
}
$('v-latest').addEventListener('click',function(){verifyTab(null)});
$('v-form').addEventListener('submit',function(e){e.preventDefault();var v=$('v-slot').value.replace(/[^0-9]/g,'');if(!v){status('Enter a slot number.',true);return}verifyTab(parseInt(v,10))});

/* ---- hero signature field ---- */
var hf=$('sigfield'),hx=hf.getContext('2d'),HW=0,HH=0,hdpr=1,hstate={n:0,order:[],ok:[],t0:0,done:false,cols:1,rows:1,fail:0};
function hsize(){var r=hf.getBoundingClientRect();hdpr=Math.min(devicePixelRatio||1,2);HW=r.width;HH=r.height;hf.width=HW*hdpr;hf.height=HH*hdpr;hx.setTransform(hdpr,0,0,hdpr,0,0)}
function hlayout(n){
  // choose a near-square grid of dots, then a radial wave order from the left
  var cols=Math.max(8,Math.round(Math.sqrt(n*1.0)));var rows=Math.ceil(n/cols);hstate.cols=cols;hstate.rows=rows;
  var ord=[];for(var i=0;i<n;i++){var cx=i%cols,cy=Math.floor(i/cols);ord.push({i:i,k:Math.hypot(cx-0,(cy-rows/2)*1.2)+((i*9301+49297)%233)/233*2.2})}
  ord.sort(function(a,b){return a.k-b.k});var rank=new Array(n);ord.forEach(function(o,j){rank[o.i]=j/n});hstate.order=rank;
}
var reduceM=matchMedia('(prefers-reduced-motion: reduce)').matches;
function hdraw(now){
  hx.clearRect(0,0,HW,HH);var n=hstate.n,cols=hstate.cols,rows=hstate.rows;
  var pad=HW*.05,cw=(HW-2*pad)/cols,ch=(HH-2*pad)/Math.max(rows,1),cell=Math.min(cw,ch),ox=(HW-cell*cols)/2,oy=(HH-cell*rows)/2;
  var p=hstate.t0?Math.min(1,(now-hstate.t0)/(reduceM?1:2600)):0;p=1-Math.pow(1-p,2.2);
  var total=Math.max(n,cols*rows);
  for(var i=0;i<total;i++){
    var cx=i%cols,cy=Math.floor(i/cols),x=ox+cx*cell+cell/2,y=oy+cy*cell+cell/2;
    var dx=(cx-cols/2)/(cols/2),dy=(cy-rows/2)/(rows/2),fall=1-Math.min(1,Math.hypot(dx,dy))*.45;
    if(i>=n){hx.fillStyle='rgba(255,74,168,.10)';hx.beginPath();hx.arc(x,y,cell*.07,0,6.283);hx.fill();continue}
    var rk=hstate.order[i],a=Math.max(0,Math.min(1,(p*1.25-rk)*6));
    var base=cell*.07,full=cell*.46*fall;
    var r=base+(full-base)*a;
    var bad=hstate.ok[i]===false;
    hx.fillStyle=a<=0?'rgba(255,74,168,.16)':bad?'#ffffff':(a<1?'#ffd0e8':'#ff4aa8');
    if(a>0&&a<1){hx.shadowColor='rgba(255,74,168,.8)';hx.shadowBlur=cell*.6}else hx.shadowBlur=0;
    hx.beginPath();hx.arc(x,y,r,0,6.283);hx.fill();
  }
  hx.shadowBlur=0;
}
function hloop(now){hdraw(now);requestAnimationFrame(hloop)}
function heroRun(){
  $('hf-state').textContent='checking';
  checkBlock(null).then(function(r){
    hstate.n=r.results.length;hstate.ok=r.results;hlayout(hstate.n);hstate.t0=performance.now();
    $('hf-state').textContent='verified';
    $('hf-line').textContent='Slot '+fmt(r.slot)+': '+fmt(r.results.length)+' signatures in '+fmt(r.tx)+' transactions, '+fmt(r.bad)+' failed. Checked in '+r.ms+' ms; the fill is slowed so you can watch it.';
    record(r);
  }).catch(function(e){$('hf-state').textContent='waiting';$('hf-line').textContent=e.message||'Could not reach the RPC node.'});
}
hsize();addEventListener('resize',hsize);requestAnimationFrame(hloop);
var heroTimer=null;
function heroSchedule(){clearInterval(heroTimer);heroTimer=setInterval(function(){if(!document.hidden&&(location.hash||'#overview')==='#overview'&&!busy)heroRun()},22000)}
heroRun();heroSchedule();

/* ---- coin slot ---- */
(function(){
  if(!COIN||!COIN.ca)return;
  var ca=String(COIN.ca).replace(/[^A-Za-z0-9]/g,'');
  if(ca.length<32)return;
  var name=String(COIN.name||'').replace(/[<>]/g,'');
  var ticker=String(COIN.ticker||'').replace(/[<>]/g,'');
  var pump='https://pump.fun/coin/'+ca;
  function copyBtn(){
    var b=document.createElement('button');b.type='button';b.className='copy';b.textContent='Copy';
    b.addEventListener('click',function(){
      var done=function(){b.textContent='Copied';setTimeout(function(){b.textContent='Copy'},1400)};
      if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(ca).then(done,function(){done()});
      else done();
    });
    return b;
  }
  var pane=document.querySelector('#coin');
  if(pane){
    var h=pane.querySelector('.h1like'); if(h)h.textContent=name+(ticker?' ('+ticker+')':'');
    var lead=pane.querySelector('.lead'); if(lead)lead.textContent='A Solana token on pump.fun. This is not an Elysium contract, and it is not required to use the tools on this site.';
  }
  var cb=$('coinbox');
  if(cb){
    cb.innerHTML='';
    var k=document.createElement('span');k.className='k';k.textContent='contract address';cb.appendChild(k);
    var title=document.createElement('b');title.textContent=(name||'token')+(ticker?'  ·  '+ticker:'');cb.appendChild(title);
    var row=document.createElement('div');row.className='ca-row';
    var addr=document.createElement('p');addr.className='ca';addr.textContent=ca;row.appendChild(addr);row.appendChild(copyBtn());
    cb.appendChild(row);
    var links=document.createElement('p');links.className='ca-links';
    var a=document.createElement('a');a.href=pump;a.target='_blank';a.rel='noopener';a.textContent='View on pump.fun';
    links.appendChild(a);cb.appendChild(links);
  }
  var strip=document.createElement('div');strip.className='ca-strip';
  var lab=document.createElement('span');lab.className='k';lab.textContent=(ticker||'token');strip.appendChild(lab);
  var sc=document.createElement('span');sc.className='ca';sc.textContent=ca;strip.appendChild(sc);
  strip.appendChild(copyBtn());
  var sa=document.createElement('a');sa.href=pump;sa.target='_blank';sa.rel='noopener';sa.textContent='pump.fun';strip.appendChild(sa);
  var bar=document.querySelector('header.bar');
  if(bar&&bar.parentNode)bar.parentNode.insertBefore(strip, bar.nextSibling);
  var foot=$('foot-coin');
  if(foot){foot.innerHTML='';var fl=document.createElement('a');fl.href='#coin';fl.textContent=ca;foot.appendChild(fl)}
  var ind=document.querySelector('#limits .limits article:last-child p');
  if(ind)ind.textContent='Not affiliated with Google, the Solana Foundation or Lean Client. The token is a Solana coin on pump.fun, not an Elysium contract.';
})();

/* ---- receipt link ---- */
$('v-share').addEventListener('click',function(){
  if(!lastSlot)return;var u=location.origin+'/?slot='+lastSlot+'#verify',b=this;
  var d=function(){b.textContent='Link copied';setTimeout(function(){b.textContent='Copy receipt link'},1500)};
  if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(u).then(d,d);else d();
});

/* ---- transaction inspector ---- */
var inBusy=false;
function inStatus(t,err){var e=$('in-status');e.textContent=t;e.className='status'+(err?' err':'')}
function inspect(sig){
  if(inBusy)return;sig=(sig||'').trim();
  if(!/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(sig)){inStatus('That does not look like a transaction signature (base58, 64 to 90 characters).',true);return}
  inBusy=true;$('in-go').disabled=true;inStatus('Fetching the transaction ...');$('in-result').hidden=true;
  edSupported().then(function(ok){if(!ok)throw new Error('This browser does not support Ed25519 in Web Crypto.');
    return rpc('getTransaction',[sig,{encoding:'base64',maxSupportedTransactionVersion:1,commitment:'finalized'}])}).then(function(t){
    if(!t)throw new Error('No finalized transaction with that signature. It may be too old for this node, or not finalized yet.');
    var raw=b64(t.transaction[0]),pt=parseTx(raw);
    if(!pt)throw new Error('This transaction is in a layout this page does not parse.');
    var cache={};
    return Promise.all(pt.items.map(function(it){return crypto.subtle.importKey('raw',it.pk,{name:'Ed25519'},false,['verify']).then(function(k){return crypto.subtle.verify({name:'Ed25519'},k,it.sig,it.msg)}).catch(function(){return false})})).then(function(rs){
      var m=t.meta||{},logs=m.logMessages||[],progs=[];
      logs.forEach(function(l){var x=/^Program (\w+) invoke \[1\]$/.exec(l);if(x&&progs.indexOf(x[1])<0)progs.push(x[1])});
      var good=rs.filter(Boolean).length;
      $('in-sigs').textContent=good+' of '+rs.length+' valid';
      $('in-ver').textContent=pt.ver+', '+raw.length+' bytes';
      $('in-slot').textContent=fmt(t.slot)+(t.blockTime?'  \u00b7  '+new Date(t.blockTime*1000).toLocaleString():'');
      $('in-res').textContent=m.err?'Failed on chain: '+JSON.stringify(m.err).slice(0,120):'Succeeded';
      $('in-fee').textContent=(m.fee!=null?fmt(m.fee)+' lamports ('+(m.fee/1e9).toFixed(9)+' SOL)':'not reported');
      $('in-cu').textContent=m.computeUnitsConsumed!=null?fmt(m.computeUnitsConsumed):'not reported';
      $('in-prog').textContent=progs.map(function(p){return (PROGS[p]||p)}).join(', ')||'none reported';
      var host=$('in-keys');host.textContent='';
      pt.keys.slice(0,24).forEach(function(k,i){var d=document.createElement('div');d.className='tr2';var a=document.createElement('span');a.className='m';a.textContent=b58(k);var b=document.createElement('span');b.className=i<pt.nsig?'yes':'';b.textContent=i<pt.nsig?(i===0?'fee payer, signer':'signer'):'account';d.appendChild(a);d.appendChild(b);host.appendChild(d)});
      if(pt.keys.length>24){var more=document.createElement('p');more.className='caption';more.textContent='Showing 24 of '+pt.keys.length+' accounts.';host.appendChild(more)}
      $('in-result').hidden=false;
      inStatus(good===rs.length?'Done. Every signature on this transaction is valid.':(rs.length-good)+' signature(s) failed.');
    });
  }).catch(function(e){inStatus(e.message||String(e),true)}).then(function(){inBusy=false;$('in-go').disabled=false});
}
$('in-form').addEventListener('submit',function(e){e.preventDefault();var v=$('in-sig').value;history.replaceState(null,'','/?sig='+encodeURIComponent(v.trim())+'#inspect');inspect(v)});
$('in-feed').addEventListener('click',function(){
  inStatus('Picking a recent transaction ...');
  checkBlock(null).then(function(r){var x=r.rows.filter(function(q){return !q.vote})[0];if(!x)throw new Error('No non-vote transaction in that block. Try again.');$('in-sig').value=x.sig;inspect(x.sig)}).catch(function(e){inStatus(e.message||String(e),true)});
});

/* ---- deep links: ?slot= and ?sig= ---- */
(function(){
  var q=new URLSearchParams(location.search),sl=q.get('slot'),sg=q.get('sig');
  if(sl&&/^\d{1,12}$/.test(sl)){location.hash='#verify';$('v-slot').value=sl;setTimeout(function(){verifyTab(parseInt(sl,10))},400)}
  else if(sg){location.hash='#inspect';$('in-sig').value=sg;setTimeout(function(){inspect(sg)},400)}
})();

/* ---- replay and chain check ---- */
var rpBusy=false;
function sh(h){return h?h.slice(0,6)+'..'+h.slice(-4):'-'}
function rpStatus(t,err){var e=$('rp-status');e.textContent=t;e.className='status'+(err?' err':'')}
function replay(){
  if(rpBusy||busy)return;rpBusy=true;$('rp-go').disabled=true;
  var N=parseInt($('rp-n').value,10)||6,blocks=[];$('rp-rows').textContent='';$('rp-tbl').hidden=true;$('rp-sum').hidden=true;
  rpStatus('Finding the latest finalized block ...');
  function walk(slot,i){
    rpStatus('Fetching block '+(i+1)+' of '+N+' (slot '+fmt(slot)+') and checking its signatures ...');
    return checkBlock(slot).then(function(r){blocks.push(r);record(r);if(blocks.length>=N)return;return walk(r.block.parentSlot,i+1)});
  }
  rpc('getSlot',[{commitment:'finalized'}]).then(function(s){return walk(s-2,0)}).then(function(){
    blocks.reverse();$('rp-tbl').hidden=false;$('rp-sum').hidden=false;
    var sigs=0,bad=0,links=0,lt=0,i=0;
    function show(){
      if(i>=blocks.length){rpStatus('Done. '+links+' of '+lt+' parent links match, '+fmt(bad)+' signatures failed out of '+fmt(sigs)+'.');return Promise.resolve()}
      var r=blocks[i],prev=blocks[i-1],linkTxt='first',cls='';
      if(prev){lt++;var okL=prev.slot===r.block.parentSlot&&prev.block.blockhash===r.block.previousBlockhash;if(okL)links++;linkTxt=okL?'yes':'NO';cls=okL?'yes':'no'}
      sigs+=r.results.length;bad+=r.bad;
      var row=document.createElement('div');row.className='tr new';
      row.innerHTML='<span>'+fmt(r.slot)+'</span><span class="m">'+fmt(r.block.parentSlot)+'</span><span>'+fmt(r.tx)+'</span><span>'+fmt(r.results.length)+'</span><span class="'+(r.bad?'no':'yes')+'">'+(r.bad?r.bad+' failed':'all valid')+'</span><span class="'+cls+'">'+linkTxt+'</span>';
      $('rp-rows').appendChild(row);
      $('rp-b').textContent=(i+1);$('rp-s').textContent=fmt(sigs);$('rp-f').textContent=fmt(bad);$('rp-l').textContent=links+' of '+lt;
      i++;rpStatus('Replaying block '+i+' of '+blocks.length+' ...');
      return new Promise(function(res){setTimeout(res,reduceM?0:650)}).then(show);
    }
    return show();
  }).catch(function(e){rpStatus(e.message||String(e),true)}).then(function(){rpBusy=false;$('rp-go').disabled=false});
}
$('rp-go').addEventListener('click',replay);

/* ---- live feed ---- */
var fdOn=true,fdLast=0,fdTimer=null,fdBusy=false;
function fdStatus(t){$('fd-status').textContent=t}
function fdTick(){
  if(!fdOn||fdBusy||busy||rpBusy||(location.hash||'')!=='#feed'||document.hidden)return;
  fdBusy=true;
  rpc('getSlot',[{commitment:'finalized'}]).then(function(s){
    s=s-2;if(s<=fdLast)return;fdLast=s;fdStatus('Checking slot '+fmt(s)+' ...');
    return checkBlock(s).then(function(r){
      record(r);var rows=r.rows.filter(function(x){return !x.vote}).slice(0,8),host=$('fd-rows');
      rows.forEach(function(x){
        var el=document.createElement('div');el.className='tr new';
        el.innerHTML='<span>'+fmt(r.slot)+'</span><span class="m">'+sh(x.sig)+'</span><span class="m">'+sh(x.payer)+'</span><span>'+x.prog.replace(/</g,'')+'</span><span>'+(x.fee!=null?fmt(x.fee)+' lam':'-')+'</span><span class="'+(x.ok&&!x.err?'yes':'no')+'">'+(!x.ok?'bad sig':x.err?'valid, tx failed':'valid')+'</span>';
        host.insertBefore(el,host.firstChild);
      });
      while(host.children.length>40)host.removeChild(host.lastChild);
      fdStatus('Slot '+fmt(r.slot)+': '+fmt(r.results.length)+' signatures checked, '+r.bad+' failed. Waiting for the next block.');
    });
  }).catch(function(e){fdStatus(e.message||'Could not fetch.')}).then(function(){fdBusy=false});
}
$('fd-toggle').addEventListener('click',function(){fdOn=!fdOn;this.textContent=fdOn?'Pause':'Resume';fdStatus(fdOn?'Resumed.':'Paused.')});
fdTimer=setInterval(fdTick,2500);addEventListener('hashchange',function(){if(location.hash==='#feed'){fdLast=0;setTimeout(fdTick,100)}});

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
