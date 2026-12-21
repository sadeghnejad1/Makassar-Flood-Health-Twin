from playwright.sync_api import sync_playwright
from pathlib import Path
from PIL import Image
with sync_playwright() as p:
 b=p.chromium.launch(args=['--enable-unsafe-swiftshader','--no-sandbox'])
 page=b.new_page(viewport={'width':1460,'height':930})
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(Path('Makassar_Twin.html').absolute().as_uri())
 page.wait_for_timeout(900)
 print(errors,page.locator('#lost').inner_text(),page.evaluate('typeof ren'))
 def snap(name):
  page.screenshot(path=name+'.png',full_page=True)
  im=Image.open(name+'.png');im.thumbnail((830,610));im.save(name+'_small.png')
 snap('Makassar_3D')
 page.locator('#plane').click()
 page.locator('#scenario').select_option(index=0)
 page.wait_for_timeout(300)
 snap('Reference')
 for i,n in enumerate([34,74,80,174,31]):
  page.locator('#scenario').select_option(index=i)
  assert page.locator('#lost').inner_text().startswith(str(n))
 page.locator('#map').click(position={'x':540,'y':330})
 print(page.locator('#detail').inner_text())
 for i in ['compare','methods']:
  page.locator('#'+i).click()
  page.locator('dialog button').click()
 for i in ['wet','hosp','access','reset','play']:page.locator('#'+i).click()
 page.wait_for_timeout(550);page.locator('#play').click()
 page.locator('#peak').click()
 page.set_viewport_size({'width':390,'height':855})
 print('mobile',page.evaluate('document.documentElement.scrollWidth'),errors)
 assert not errors
 b.close()
