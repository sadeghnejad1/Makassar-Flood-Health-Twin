"""Run against a local copy. Block every Google host. No provider credentials."""
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import tempfile,os
from urllib.parse import urlsplit
out=Path(os.environ.get("PREVIEW_DIR",tempfile.gettempdir()))
live=os.environ.get('MAKASSAR_LIVE')=='1'
base='https://mikegeoai.com' if live else 'http://127.0.0.1:8797'
with sync_playwright() as pw:
 b=pw.chromium.launch(args=['--enable-unsafe-swiftshader'])
 for width,height in [(1440,970),(390,844)]:
  page=b.new_page(viewport=dict(width=width,height=height))
  errors=[];blocked=[];attempts=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  def route(r):
   u=urlsplit(r.request.url)
   if u.hostname==urlsplit(base).hostname:
    if u.path=='/api/makassar':
     attempts.append(u.query)
     if live or not os.environ.get('PREVIEW_SERVER'):
      return r.fulfill(status=429,json={'error':'limit'})
    if live or os.environ.get('PREVIEW_SERVER'):return r.continue_()

    root=Path(__file__).resolve().parents[1]/'dist'
    asset=(root/u.path.lstrip('/')).resolve()
    assert asset.is_relative_to(root)
    return r.fulfill(path=asset/'index.html' if asset.is_dir() else asset)
   if live and u.hostname=='static.cloudflareinsights.com':return r.abort()
   if u.hostname=='api.open-meteo.com':
    if width==390:return r.abort()
    if os.environ.get('REAL_WEATHER'):return r.continue_()
    return r.fulfill(status=200,json={'current':{'temperature_2m':28,'precipitation':0,'interval':900,'time':'2026-12-22T12:00'}},headers={'Access-Control-Allow-Origin':'*'})
   blocked.append(u.hostname);r.abort()
  page.route('**/*',route)
  page.goto(base+'/makassar/')
  L=page.locator
  expect(L('#lost')).to_have_text('174',timeout=25000)
  assert not attempts
  L('#scenario').select_option(index=4)
  expect(L('#lost')).to_have_text('31')
  L('#weather').click()
  expect(L('#forecast')).to_contain_text('Open-Meteo' if width>400 else 'unavailable',timeout=14000)
  for mode in ['traffic','tiles','tiles']:
   L('#mode').select_option(mode)
   expect(L('#mapnote')).to_contain_text('Usage limit')
   expect(L('#mode')).to_have_value('city')
   expect(L('#local')).to_be_visible()
  assert len(attempts)==3,attempts
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  page.mouse.move(1,1)
  page.evaluate('scrollTo(0,0)')
  page.evaluate('document.fonts.ready')
  page.screenshot(path=str(out/f'makassar-limit-{width}.png'),full_page=True)
  L('#district').click()
  expect(L('#district')).to_contain_text('sample')
  L('#scenario').select_option(index=3)
  expect(L('#lost')).to_have_text('174')
  assert not errors and not blocked,(errors,blocked)
  print(width,'PASS',attempts,L('#forecast').inner_text(), 'zero Google requests')
  page.close()
 b.close()
