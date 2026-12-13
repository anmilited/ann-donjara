"""Run with cafe.py listening on port 3031."""
from playwright.sync_api import sync_playwright

URL = 'http://127.0.0.1:3031/'
errors = []
external = []


def new(url):
    context = browser.new_context()
    context.on('request', lambda r: external.append(r.url) if r.url.startswith('http') and not r.url.startswith(URL) else None)
    page = context.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.set_default_timeout(6000)
    page.goto(url)
    page.wait_for_selector('#status:text("試遊版")')
    return page


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    host = new(URL)
    host.click('#setup summary')
    host.fill('#name', 'みりこ')
    host.click('#create')
    host.wait_for_selector('#lobby')
    guest = new(host.url)
    guest.click('#setup summary')
    guest.fill('#name', '杏')
    guest.click('#join')
    host.click('#start')
    for page, count in [(host, 11), (guest, 10)]:
        page.wait_for_selector('#hand button')
        assert page.locator('#hand button').count() == count
    host.locator('#hand button').last.click()
    host.click('#discard')
    guest.wait_for_selector('.river .tile')
    guest.click('#inspect')
    guest.wait_for_selector('.inspect #rivers .tile')
    assert guest.locator('#rivers').evaluate("e=>getComputedStyle(e).opacity") == '1'
    guest.keyboard.press('Escape')
    assert guest.locator('#inspect').get_attribute('aria-expanded') == 'false'
    viewer = new(host.url)
    viewer.click('#setup summary')
    viewer.fill('#name', '観客')
    viewer.click('#join')
    viewer.wait_for_selector('#rivers .tile')
    assert viewer.locator('#hand button').count() == 0
    for participant in (viewer, guest, host):
        participant.context.close()
    print('room / discard / private hands OK')
    member = new(URL+'?member&cloud-sync-preview=1')
    member.click('#sound')
    member.click('.cloud-profile-preview button:text-is("同期")')
    member.wait_for_timeout(300)
    assert member.evaluate("Object.keys(localStorage).some(k=>k.startsWith('diorama002:profile:'))")
    member.click('#quick')
    member.click('[data-cat=left]')
    member.wait_for_selector('[data-cat=left] .feeling')
    member.click('#liveToggle')
    member.wait_for_selector('#liveState:text("公開中")',state="attached")
    watch = member.context.new_page()
    watch.goto(URL+member.locator('#watchLink').get_attribute('href'))
    watch.wait_for_selector('.spectate-info')
    assert watch.locator('#hand').count() == 0
    watch.close()
    print('local profile / consent / watch OK')
    for width,height in [(1360,800),(390,844),(844,390),(360,640),(667,375)]:
        member.set_viewport_size(dict(width=width,height=height))
        member.wait_for_timeout(250)
        assert member.evaluate("""() => {
            const c=document.getElementById('porcelain')
            const ctx=c.getContext('2d')
            const data=ctx.getImageData(0,0,c.width,c.height).data
            return c.width>0 && data.some((a,i)=>i%4===3 && a>128)
        }""")
        assert member.evaluate("""() => [...document.querySelectorAll('#hand button,#actions button:not([hidden])')].every(el=>{
           const r=el.getBoundingClientRect()
           return r.top>=0 && r.bottom<=innerHeight && r.left>=0 && r.right<=innerWidth
        })"""),(width,height)
    member.click('#leave')
    for n in [2,3,5,6,7,8]:
        member.click('#setup summary')
        member.select_option('#size',str(n))
        member.click('#setup summary')
        member.click('#quick')
        member.wait_for_selector('#hand .drawn')
        assert member.locator('#players .player').count() == n
        member.locator('#hand button').first.click()
        member.click('#discard')
        member.wait_for_selector('#rivers .tile')
        member.wait_for_timeout(400)
        assert member.evaluate("""() => {
            const c=document.getElementById('porcelain')
            return c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((a,i)=>i%4===3 && a>128)
        }""")
        member.click('#leave')
    print('2–8 seats / layout / canvas / discard OK')
    assert not external and not errors,(external,errors)
    print('5 viewports / no external requests OK')
    browser.close()
