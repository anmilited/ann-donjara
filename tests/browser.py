"""Run with cafe.py listening on port 3030."""
from playwright.sync_api import sync_playwright

URL = 'http://127.0.0.1:3030/'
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
    viewer = new(host.url)
    viewer.click('#setup summary')
    viewer.fill('#name', '観客')
    viewer.click('#join')
    viewer.wait_for_selector('#rivers .tile')
    assert viewer.locator('#hand button').count() == 0
    print('room / discard / private hands OK')
    member = new(URL+'?member&cloud-sync-preview=1')
    member.click('#sound')
    member.click('.cloud-profile-preview button:text-is("同期")')
    member.wait_for_timeout(300)
    assert member.evaluate("Object.keys(localStorage).some(k=>k.startsWith('cafe002:profile:'))")
    member.click('#quick')
    member.click('#liveToggle')
    member.wait_for_selector('#liveState:text("公開中")',state="attached")
    watch = member.context.new_page()
    watch.goto(URL+member.locator('#watchLink').get_attribute('href'))
    watch.wait_for_selector('.spectate-info')
    assert watch.locator('#hand').count() == 0
    print('local profile / consent / watch OK')
    for width,height in [(1360,800),(390,844),(844,390),(360,640),(667,375)]:
        member.set_viewport_size(dict(width=width,height=height))
        member.wait_for_timeout(250)
        assert member.evaluate("""() => [...document.querySelectorAll('#hand button,#actions button:not([hidden])')].every(el=>{
           const r=el.getBoundingClientRect()
           return r.top>=0 && r.bottom<=innerHeight && r.left>=0 && r.right<=innerWidth
        })"""),(width,height)
    assert not external and not errors,(external,errors)
    print('5 viewports / no external requests OK')
    browser.close()
