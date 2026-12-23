import json,time,os,urllib.request,asyncio
from pathlib import Path
from playwright.sync_api import sync_playwright
BASE=Path.cwd()
def rpc(method,params):
 req=urllib.request.Request('http://127.0.0.1:8545',json.dumps({'jsonrpc':'2.0','id':1,'method':method,'params':params}).encode(),{'Content-Type':'application/json'})
 with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(req,timeout=20) as response: payload=json.load(response)
 if 'error' in payload:return {'error':payload['error']}
 return {'result':payload['result']}
def main():
 config=json.loads((BASE/'docs/deployment.json').read_text())
 accounts=rpc('eth_accounts',[])['result']
 out=BASE/'evidence'
 frames=out/'frames';frames.mkdir(exist_ok=True)
 # Bridge exists only in automation, not shipped in docs/.
 # Hardhat node signs with its disposable local accounts.
 init="""(() => {const listeners={};let chain='0x7a69';let reject=false;const accounts=ACCOUNTS;
 window.testWallet={setChain(v){chain=v;},rejectNext(){reject=true;}};
 const wallet={on(name,cb){(listeners[name]??=[]).push(cb)},removeListener(name,cb){listeners[name]=(listeners[name]||[]).filter(x=>x!==cb)},async request({method,params=[]}){
 if(method==='eth_chainId')return chain;
 if(method==='eth_requestAccounts'||method==='eth_accounts')return [accounts[0]];
 if(method==='wallet_switchEthereumChain'){chain=params[0].chainId;return null;}
 if(method==='eth_sendTransaction'&&reject){reject=false;throw Object.assign(new Error('User rejected'),{code:4001});}
 if(chain!=='0x7a69')throw Object.assign(new Error('Wrong chain'),{code:4901});
 const r=await window.localRpc(method,params);if(r.error)throw Object.assign(new Error(r.error.message),r.error);return r.result;
 }};Object.defineProperty(window,'ethereum',{value:wallet,configurable:false});})();""".replace('ACCOUNTS',json.dumps(accounts))
 results=[]
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=os.environ.get('CHROME_BIN'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
  context=browser.new_context(viewport={'width':1280,'height':960},device_scale_factor=1,record_video_dir=str(out/'video') if os.getenv('RECORD') else None,record_video_size={'width':1280,'height':960})
  context.expose_function('localRpc',rpc)
  context.add_init_script(init)
  page=context.new_page();page.on('pageerror',lambda e: print('PAGE ERROR',e))
  page.goto('http://127.0.0.1:8080/')
  page.locator('#network').wait_for();page.wait_for_function("document.querySelector('#network').textContent.includes('Hardhat')")
  # Explicitly label the test harness in the recording.
  page.evaluate("""()=>{const b=document.createElement('div');b.textContent='LOCAL TEST WALLET • AUTOMATED DEMONSTRATION • Hardhat chain 31337';b.style.cssText='position:fixed;bottom:0;left:0;right:0;background:#153f3b;color:white;text-align:center;z-index:9999;font:600 13px Arial;padding:8px';document.body.append(b)}""")
  def mark(name,hold=0):
   page.screenshot(path=str(frames/(str(len(results)+1).zfill(2)+'-'+name.replace(' ','-')+'.png')),full_page=False)
   results.append(name);print('PASS:',name,flush=True)
   if os.getenv('RECORD'):page.wait_for_timeout(hold*1000)
  mark('App loaded',8)
  page.evaluate("testWallet.setChain('0x1')")
  page.locator('#connect').click();page.wait_for_function("document.querySelector('#status').textContent.includes('Wrong network')")
  assert page.locator('#issue').is_disabled()
  mark('Wrong network blocked',10)
  page.evaluate("testWallet.setChain('0x7a69')")
  page.locator('#connect').click();page.wait_for_function("document.querySelector('#role').textContent.includes('Authorized issuer')")
  assert accounts[0].lower() in page.locator('#account').inner_text().lower()
  mark('Wallet connected and authorized',12)
  page.locator('#issueId').fill('PHARMACY-BATCH-027');page.locator('#batch').fill('LOT-DEMO-027');page.locator('#expiry').fill('2028-12-31')
  page.locator('#issueFile').set_input_files(str(BASE/'fixtures/pharmacy-batch-certificate.txt'))
  mark('Issue form with file',12)
  page.evaluate('testWallet.rejectNext()')
  page.locator('#issue').click();page.wait_for_function("document.querySelector('#status').textContent.includes('rejected by user')")
  mark('User rejection handled',10)
  # Delay RPC send only in harness to make pending state visible, but do not falsify result.
  page.evaluate("""()=>{const req=window.ethereum.request.bind(window.ethereum);window.ethereum.request=async function(q){if(q.method==='eth_sendTransaction')await new Promise(r=>setTimeout(r,1200));return req(q)}}""")
  page.locator('#issue').click();page.wait_for_function("document.querySelector('#status').classList.contains('pending')")
  mark('Pending transaction',0)
  page.wait_for_function("document.querySelector('#issueResult').textContent.includes('Record issued successfully')",timeout=30000)
  page.wait_for_function("document.querySelector('#events').textContent.includes('RecordIssued')")
  issue_result=page.locator('#issueResult').inner_text()
  mark('Mined record and event',16)
  page.locator('#verifyFile').set_input_files(str(BASE/'fixtures/pharmacy-batch-certificate.txt'));page.locator('#verify').click()
  page.wait_for_function("document.querySelector('#verifyResult').textContent.includes('Valid document')")
  verify_result=page.locator('#verifyResult').inner_text()
  mark('Matching document verified',15)
  page.locator('#verifyFile').set_input_files({'name':'tampered.txt','mimeType':'text/plain','buffer':b'Altered document bytes'})
  page.locator('#verify').click();page.wait_for_function("document.querySelector('#verifyResult').textContent.includes('Invalid document')")
  tamper_result=page.locator('#verifyResult').inner_text()
  mark('Tampered document rejected',12)
  page.locator('#refresh').click();page.wait_for_function("document.querySelector('#status').textContent.includes('history refreshed')")
  page.locator('#events').scroll_into_view_if_needed()
  mark('On-chain event history',10)
  (out/'browser-results.json').write_text(json.dumps({'provider':'Test-only EIP-1193 bridge to real local Hardhat RPC; no MetaMask','chainId':config['chainId'],'contract':config['address'],'checks':results,'issue':issue_result,'verify':verify_result,'tampered':tamper_result,'events':page.locator('#events').inner_text()},indent=2))
  context.close();browser.close()
if __name__=='__main__':main()
