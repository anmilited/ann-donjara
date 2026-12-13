"""Intercept all external HTTP. Use SDK files from a local npm pack firebase@13.4.0."""
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
BASE='http://127.0.0.1:3040/'
SDK=Path(os.environ['FIREBASE_BROWSER_SDK'])
errors=[]
stub="""
const uid=window.testId
export const openCloudSave=()=>({
 uid,close(){},
 hydrate:()=>({token:null,pending:false,status:'synced',record:{payload:'{"muted":true}'}}),
 stage:(slot,value)=>{window.saved=value.payload;return {token:'test'}},
 flush:()=>({token:'test',status:'synced'})
})
export const getPortalSession=()=>({auth:{currentUser:{uid}},api:{onAuthStateChanged(){}}})
export const getPortalPlayer=()=>({uid,nickname:'猫'+uid})
export const submitResult=data=>{window.results.push(data);return {status:'saved'}}
export const startBroadcast=({state})=>{
 window.frameData=state
 return {update:f=>window.frameData=f,stop:async()=>{window.frameData=null}}
}
export const parseWatchLink=()=>({id:'test'})
export const watchBroadcast=({onStatus,onFrame})=>{onStatus('live');onFrame(window.testFrame);return {stop(){}}}
"""
# Older firebase-server implements listen, not one-shot get or disconnect hooks.
db="""
import * as sdk from '/db-sdk.js'
export * from '/db-sdk.js'
export function getDatabase(app){
 const db=sdk.getDatabase(app)
 sdk.connectDatabaseEmulator(db,'127.0.0.1',5499,{mockUserToken:{sub:window.testId}})
 return db
}
export const get=r=>new Promise((ok,fail)=>sdk.onValue(r,ok,fail,{onlyOnce:true}))
export const onDisconnect=()=>({update:async()=>{}})
"""
def route(r):
    url=r.request.url
    u=urlsplit(url)
    name=Path(u.path).name
    def js(text):
        r.fulfill(body=text,content_type='text/javascript',headers={'Access-Control-Allow-Origin':'*'})
    if url.startswith(BASE):
        if name=='boot.js':
            return js(Path('boot.js').read_text().replace('https://anmilited.github.io',BASE[:-1]).replace(r'\/ann-donjara',''))
        if name=='db-sdk.js':return js((SDK/'firebase-database.js').read_text())
        return r.continue_()
    if u.hostname=='www.gstatic.com':
        if name=='firebase-auth.js':return js('export const getAuth=()=>({}),signInAnonymously=async()=>({user:{uid:window.testId}})')
        if name=='firebase-app.js':return js((SDK/name).read_text())
        if name=='firebase-database.js':return js(db.replace("'/db-sdk.js'","'"+BASE+"db-sdk.js'"))
    if u.hostname=='anmilited.github.io' and name in ['portal-sdk.js','spectate-sdk.js','cloud-save-sdk.js']:return js(stub)
    errors.append(u.hostname)
    r.abort()

def new(uid,url=BASE,frame=None):
    ctx=browser.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block')
    ctx.route('**/*',route)
    ctx.route_web_socket('**/*',lambda ws:ws.connect_to_server() if ws.url.startswith('ws://127.0.0.1:5499/') else ws.close())
    import json
    ctx.add_init_script(f"window.testId='{uid}';window.results=[];window.testFrame={json.dumps(frame)}")
    p=ctx.new_page()
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('console',lambda m:print(m.text[:160]) if m.type in ('error','warning') else None)
    p.set_default_timeout(6500)
    p.goto(url)
    if not frame:p.wait_for_selector('#status:text("接続済み")')
    return p

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    a=new('a')
    try:
        a.tap('#setup summary')
        a.select_option('#size','2')
        a.select_option('#rounds','1')
        a.tap('#create')
        a.wait_for_selector('#lobby')
        print('room OK')
        b=new('b',a.url)
        b.tap('#join')
        a.tap('#start')
        a.wait_for_selector('#hand button')
        b.wait_for_selector('#hand button')
        assert [x.locator('#hand button').count() for x in (a,b)]==[11,10]
        print('deal OK')
        a.tap('#liveToggle')
        a.wait_for_timeout(500)
        assert not a.evaluate('!!window.frameData')
        b.tap('#liveToggle')
        a.wait_for_function('()=>!!window.frameData')
        f=a.evaluate('window.frameData')
        assert all('id' not in x and 'hand' not in x for x in f['players'])
        w=new('watch',BASE+'?watch=1',f)
        w.wait_for_selector('.spectate-info')
        assert not w.locator('#hand').count()
        w.close()
        a.locator('#hand button').last.tap()
        a.tap('#discard')
        b.wait_for_selector('.river .tile')
        print('live consent, public frame, discard OK')
        v=new('visitor',a.url)
        v.tap('#join')
        v.wait_for_selector('.river .tile')
        assert not v.locator('#hand button').count()
        v.close()
        a.tap('#liveToggle')
        a.wait_for_function('()=>!window.frameData')
        print('room spectate and consent withdrawal OK')
        assert not a.evaluate('window.results.length')
        a.reload()
        a.tap('#join')
        a.wait_for_selector('#hand button')
        assert a.locator('#hand button').count()==10
        print('mid-round host rejoin OK')
        b.close()
        a.tap('#leave')
        a.tap('#setup summary')
        a.select_option('#size','4')
        a.select_option("#rounds","1")
        a.select_option('#ponSetting','off')
        a.tap('#setup summary')
        # A deterministic Fisher-Yates fixture deals 9 grey, 1 tabby and a wild.
        a.evaluate('Math.random=()=>0.999999')
        a.tap('#quick')
        a.wait_for_selector('#tsumo:enabled')
        assert a.locator('#hand button').count()==11 and not a.is_visible('#pon')
        a.tap('#tsumo')
        a.wait_for_selector('#portalResult:text("ランキング反映済み")')
        results=a.evaluate('window.results')
        assert sorted(x['metric'] for x in results)==['high_score','matches','wins']
        assert len(set(x['resultId'] for x in results))==1
        assert all(x['playerUid']=='a' for x in results)
        a.reload()
        a.wait_for_selector('#join:enabled')
        a.tap('#join')
        a.wait_for_selector('#portalResult:text("ランキング反映済み")')
        assert not a.evaluate('window.results.length')
        print('CPU fill / pon off / ranking metrics / rejoin dedup OK')
        c=new('cloud',BASE+'?cloud-sync-preview=1')
        c.wait_for_selector('#sound:text("音 OFF")')
        c.tap('#sound')
        c.tap('.cloud-profile-preview button:text-is("同期")')
        c.wait_for_function('()=>!!window.saved')
        assert c.evaluate('JSON.parse(window.saved).muted') is False
        print('cloud profile read/write OK')
        assert not errors,errors
    finally:
        print('errors',errors,'UI',a.locator('#error').text_content())
        browser.close()
