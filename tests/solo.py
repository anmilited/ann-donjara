"""Serve public/ on 3040 before running. No application server required."""
from playwright.sync_api import sync_playwright

URL = 'http://127.0.0.1:3040/'
errors, requests = [], []
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    ctx = browser.new_context(viewport={'width':390,'height':844}, has_touch=True, is_mobile=True)
    page = ctx.new_page()
    page.set_default_timeout(5000)
    page.on('pageerror',lambda err: errors.append(str(err)))
    page.on('request',lambda r: requests.append(r.url))
    page.on('requestfailed',lambda r: errors.append(r.url))
    page.on('response',lambda r: errors.append(r.url) if r.status >= 400 else None)
    page.add_init_script("""window.notes=0
    const start=OscillatorNode.prototype.start
    OscillatorNode.prototype.start=function(...args){
      window.notes++; window.audioContext=this.context; return start.apply(this,args)
    }""")
    page.clock.install()
    page.goto(URL,wait_until='networkidle')
    assert all(u.startswith(URL) for u in requests)
    assert all(URL+asset in requests for asset in ['patisserie.png','patisserie-tall.png'])
    requests.clear()
    ctx.set_offline(True)
    page.tap('#quick')
    assert page.locator('#hand button').count()==11
    page.tap('[data-cat=left]')
    page.wait_for_selector('.feeling')
    page.wait_for_timeout(1100)
    assert page.evaluate('window.notes>5 && audioContext.state==="running"')
    page.tap('#sound')
    page.wait_for_function('()=>audioContext.state==="suspended"')
    page.tap('#sound')
    page.wait_for_function('()=>audioContext.state==="running"')
    assert page.evaluate("document.querySelector('#porcelain').width>0")
    page.locator('#hand button').last.tap()
    page.tap('#discard')
    page.wait_for_selector('#rivers .tile')
    page.tap('#inspect')
    page.wait_for_selector('.inspect')
    page.tap('#inspect')
    page.tap('#leave')
    page.tap('#setup summary')
    page.select_option('#rounds','1')
    page.tap('#create')
    for w,h in [(390,844),(844,390),(360,640),(667,375),(1360,800)]:
        page.set_viewport_size({'width':w,'height':h})
        page.wait_for_timeout(180)
        assert page.evaluate("""() => [...document.querySelectorAll('#hand button,#actions button:not([hidden])')].every(el=>{
          const r=el.getBoundingClientRect()
          return r.top>=0 && r.bottom<=innerHeight && r.left>=0 && r.right<=innerWidth
        })"""), (w,h)
    page.set_viewport_size({'width':390,'height':844})
    for i in range(500):
        if page.is_visible('#next'):
            break
        page.evaluate("""() => {
          for(const id of ['tsumo','ron','pass']){
            const b=document.getElementById(id)
            if(!b.disabled){b.click();return}
          }
          const tile=document.querySelector('#hand .drawn')
          if(tile){tile.click();document.querySelector('#discard').click()}
        }""")
        page.clock.fast_forward(1050)
    assert '総合優勝' in page.locator('#result').inner_text(), errors
    page.tap('#next')
    page.wait_for_selector('#hand .drawn')
    assert page.locator('#result').inner_text()==''
    assert not errors and not requests,(errors,requests)
    print('Offline touch, settings, five viewports, finish and restart OK. Zero post-load requests.')
    browser.close()
