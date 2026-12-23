'use strict';
const $=id=>document.getElementById(id);
let config, abi, provider, signer, contract, activeAccount, ready=false, busy=false, isOwner=false, isIssuer=false, generation=0;
const networkName=n=>n===31337?'Hardhat Local':n===11155111?'Sepolia':'Unsupported network';
const short=s=>s?s.slice(0,10)+'…'+s.slice(-6):'—';
const status=(msg,type='info')=>{$('status').className='notice '+type;$('status').textContent=msg;};
function message(e){if(e.code===4001||e.code==='ACTION_REJECTED'||e.info?.error?.code===4001)return 'Wallet request rejected by user. Nothing was submitted.';return e.revert?.name||e.reason||e.shortMessage||e.message||String(e);}
function controls(){
 $('connect').disabled=busy;
 $('issue').disabled=busy||!ready||!isIssuer;
 $('verify').disabled=busy||!ready;
 $('refresh').disabled=busy||!ready;
 $('authorize').disabled=busy||!ready||!isOwner||isIssuer;
 $('applyConfig').disabled=busy;$('switchNetwork').disabled=busy;
}
function setBusy(v){busy=v;controls();}
function reset(){generation++;ready=false;isIssuer=false;isOwner=false;contract=null;signer=null;provider=null;controls();}
function showConfig(){
 $('network').textContent=networkName(config.chainId)+' · '+config.chainId;
 $('contractDisplay').textContent=config.address?short(config.address):'No contract address configured';
 $('contractDisplay').title=config.address||'';
 $('chain').value=String(config.chainId);$('address').value=config.address||'';$('startBlock').value=config.deploymentBlock||0;
}
function row(values){const tr=document.createElement('tr');values.forEach(v=>{const td=document.createElement('td');td.textContent=v;td.title=v;tr.append(td)});return tr;}
function emptyEvents(msg){const td=document.createElement('td');td.colSpan=4;td.className='empty';td.textContent=msg;const tr=document.createElement('tr');tr.append(td);$('events').replaceChildren(tr);}
function displayResult(id,title,lines,invalid=false){const div=$(id), heading=document.createElement('strong');heading.textContent=title;div.replaceChildren(heading);for(const line of lines){const p=document.createElement('div');p.textContent=line;div.append(p)}div.className='result'+(invalid?' invalid':'');div.hidden=false;}
async function checkChain(){
 if(!window.ethereum)throw Error('No browser wallet detected. Install MetaMask or a compatible wallet.');
 const chain=Number(BigInt(await window.ethereum.request({method:'eth_chainId'})));
 if(chain!==config.chainId){reset();$('networkBadge').className='pill bad';$('networkBadge').textContent='Wrong network · '+chain;$('role').textContent='Switch to '+networkName(config.chainId)+' before proceeding.';emptyEvents('Wrong network. No contract calls made.');throw Error('Wrong network: switch to '+networkName(config.chainId)+' ('+config.chainId+').');}
 return chain;
}
async function connect(request=true){
 reset(); if(!window.ethereum)throw Error('No browser wallet detected. Install MetaMask or a compatible wallet.');
 const accounts=await window.ethereum.request({method:request?'eth_requestAccounts':'eth_accounts'});
 if(!accounts.length){activeAccount=null;$('account').textContent='Not connected';$('role').textContent='Connect a wallet to continue.';$('networkBadge').textContent='Wallet disconnected';$('networkBadge').className='pill neutral';emptyEvents('Connect your wallet to load events.');return;}
 activeAccount=ethers.getAddress(accounts[0]);$('account').textContent=activeAccount;
 await checkChain();$('networkBadge').className='pill ok';$('networkBadge').textContent=networkName(config.chainId);
 if(!ethers.isAddress(config.address)||config.address===ethers.ZeroAddress)throw Error('Set the deployed registry address in Network settings.');
 provider=new ethers.BrowserProvider(window.ethereum);
 if(await provider.getCode(config.address)==='0x')throw Error('No contract code at this address on the selected network. Deploy the registry first.');
 signer=await provider.getSigner(activeAccount);
 contract=new ethers.Contract(config.address,abi,signer);
 const [owner,issuerFlag]=await Promise.all([contract.owner(),contract.issuers(activeAccount)]);
 isOwner=owner.toLowerCase()===activeAccount.toLowerCase();isIssuer=issuerFlag;
 ready=true;$('role').textContent=(isOwner?'Owner · ':'')+(isIssuer?'Authorized issuer':'Public verifier');
 $('connect').textContent='Reconnect wallet';controls();status('Wallet connected. Correct chain and registry confirmed.','success');
 await history();
}
function labelHash(s){const v=s.trim();if(!v)throw Error('Record or batch label is required.');return ethers.isHexString(v,32)?v:ethers.id(v);}
async function fileHash(input){const f=$(input).files[0];if(!f)throw Error('Choose a file.');return ethers.sha256(new Uint8Array(await f.arrayBuffer()));}
async function history(){
 if(!ready)return;
 const g=generation;await checkChain();
 const latest=Number(BigInt(await provider.send('eth_blockNumber',[])));
 const start=Number(config.deploymentBlock);
 if(start>latest){emptyEvents('Deployment block is beyond the latest block. Check settings.');return;}
 const evs=[];let end=latest;
 // Bounded block ranges, newest first; stop as soon as there are >=10.
 while(end>=start&&evs.length<10){
   if(g!==generation)return;
   const from=Math.max(start,end-1999);
   const logs=await provider.getLogs({address:config.address,fromBlock:from,toBlock:end});
   for(const log of logs){let parsed;try{parsed=contract.interface.parseLog(log)}catch{continue;}if(parsed)evs.push({name:parsed.name,arg:parsed.args[0],block:log.blockNumber,index:log.index,tx:log.transactionHash});}
   end=from-1;
 }
 if(g!==generation)return;
 evs.sort((a,b)=>b.block-a.block||b.index-a.index);
 if(!evs.length){emptyEvents('No registry events yet.');return;}
 $('events').replaceChildren(...evs.slice(0,10).map(e=>row([e.name,short(String(e.arg)),String(e.block),short(e.tx)])));
}
async function action(fn){if(busy)return;setBusy(true);try{await fn();}catch(e){status(message(e),'error');}finally{setBusy(false);}}
$('connect').onclick=()=>action(()=>connect(true));
$('settingsToggle').onclick=()=>{const hidden=$('settings').hidden;$('settings').hidden=!hidden;$('settingsToggle').setAttribute('aria-expanded',String(hidden));};
$('applyConfig').onclick=()=>action(async()=>{
 const chainId=Number($('chain').value),address=$('address').value.trim(),deploymentBlock=Number($('startBlock').value);
 if(![31337,11155111].includes(chainId)||!ethers.isAddress(address)||!Number.isSafeInteger(deploymentBlock)||deploymentBlock<0)throw Error('Enter a valid registry address, network and deployment block.');
 config={chainId,address:ethers.getAddress(address),deploymentBlock};reset();showConfig();emptyEvents('Checking registry…');$('issueResult').hidden=true;$('verifyResult').hidden=true;await connect(false);
});
$('switchNetwork').onclick=()=>action(async()=>{
 if(!window.ethereum)throw Error('No browser wallet detected.');
 await window.ethereum.request({method:'wallet_switchEthereumChain',params:[{chainId:ethers.toQuantity(config.chainId)}]});
 await connect(false);
});
$('refresh').onclick=()=>action(async()=>{await history();status('Event history refreshed.','success');});
$('authorize').onclick=()=>action(async()=>{
 await checkChain();if(!ready||!isOwner||isIssuer)throw Error('Only the owner can authorize their own account.');
 status('Confirm issuer authorization in your wallet.','pending');
 const tx=await contract.addIssuer(activeAccount);status('Authorization submitted. Waiting for receipt: '+tx.hash,'pending');await tx.wait();await connect(false);status('Wallet authorized as issuer.','success');
});
$('issueForm').onsubmit=e=>{e.preventDefault();action(async()=>{
 await checkChain();if(!ready||!isIssuer)throw Error('Connect an authorized issuer on the correct network.');
 const id=labelHash($('issueId').value),batch=labelHash($('batch').value),hash=await fileHash('issueFile');
 const expiry=Math.floor(Date.parse($('expiry').value+'T00:00:00Z')/1000);
 if(!Number.isFinite(expiry)||expiry<=Math.floor(Date.now()/1000))throw Error('Choose a future UTC expiry date.');
 await checkChain();status('Confirm the issue transaction in your wallet.','pending');
 $('issueResult').hidden=true;
 const tx=await contract.issue(id,hash,batch,expiry);
 status('Transaction submitted. Waiting for receipt: '+tx.hash,'pending');
 const receipt=await tx.wait();if(receipt.status!==1)throw Error('Transaction failed.');
 displayResult('issueResult','Record issued successfully',['Block: '+receipt.blockNumber+' · Gas: '+receipt.gasUsed,'Transaction: '+receipt.hash,'Record ID: '+id,'SHA-256: '+hash]);
 status('Record issued and confirmed.','success');$('verifyId').value=$('issueId').value;try{await history()}catch(e){status('Record confirmed, but history could not refresh: '+message(e),'info');}
 });};
$('verifyForm').onsubmit=e=>{e.preventDefault();action(async()=>{
 await checkChain();if(!ready)throw Error('Connect to the correct registry first.');
 $('verifyResult').hidden=true;
 const id=labelHash($('verifyId').value),hash=await fileHash('verifyFile');
 await checkChain();const valid=await contract.verify(id,hash);const r=await contract.records(id);
 const reason=valid?'File hash matches an active record.':r.issuedAt===0n?'Record does not exist.':r.revoked?'Record is revoked.':r.docHash.toLowerCase()!==hash.toLowerCase()?'File hash does not match.':'Record has expired.';
 displayResult('verifyResult',valid?'✓ Valid document':'✕ Invalid document',[reason,'SHA-256: '+hash,'Record ID: '+id],!valid);
 status(valid?'Read-only verification passed. No transaction was signed.':'Read-only verification failed: '+reason,valid?'success':'error');
 });};
(async()=>{
 try{const r=await fetch('deployment.json');if(!r.ok)throw Error('Missing deployment.json');const d=await r.json();abi=d.abi;config={chainId:d.chainId,address:d.address,deploymentBlock:d.deploymentBlock};showConfig();const date=new Date(Date.now()+365*86400000).toISOString().slice(0,10);$('expiry').value=date;
 if(window.ethereum?.on){const change=()=>{reset();$('issueResult').hidden=true;$('verifyResult').hidden=true;if(busy){status('Wallet changed during operation. Reconnect before continuing.','error');return;}action(()=>connect(false));};window.ethereum.on('accountsChanged',change);window.ethereum.on('chainChanged',change);}
 }catch(e){status('Configuration error: '+message(e),'error');}controls();
})();
