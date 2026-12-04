"""Browser regression for the local Fertini visual-only admin preview.

Start the app on loopback with the documented visual-only preview flags,
then run this file with Python Playwright and Chromium installed. API reads
and writes in this test are intercepted and answered with synthetic data.
"""
import asyncio
import os
from urllib.parse import parse_qs,urlparse
from playwright.async_api import async_playwright

base=os.environ.get('FERTINI_TEST_BASE_URL','http://127.0.0.1:3132').rstrip('/')
assert urlparse(base).hostname in {'localhost','127.0.0.1','::1'}, 'Use a local visual-only admin preview'
threads=[dict(id=11,visitorName='آزمایش آلفا',subject='پرسش اول',status='OPEN'),dict(id=22,visitorName='آزمایش بتا',subject='پرسش دوم',status='OPEN')]
async def main():
 async with async_playwright() as pw:
  browser=await pw.chromium.launch(executable_path=os.environ.get('FERTINI_TEST_CHROMIUM'),headless=True,args=['--disable-dev-shm-usage'])
  ctx=await browser.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,device_scale_factor=1)
  page=await ctx.new_page()
  hold_a=asyncio.Event(); release_a=asyncio.Event(); hold_send=asyncio.Event(); release_send=asyncio.Event()
  a_reads=0; posted=[]
  async def mock(route):
   nonlocal a_reads
   if route.request.method=='POST':
    payload=route.request.post_data_json;posted.append(payload)
    if payload.get('action')=='chatReply':
     hold_send.set();await release_send.wait()
    await route.fulfill(json={'success':True});return
   q=parse_qs(urlparse(route.request.url).query)
   view=q.get('view',[''])[0]
   if view=='threads':
    data={'items':threads}
   elif view=='thread':
    tid=int(q['id'][0]);row=next(t for t in threads if t['id']==tid)
    if tid==11:
     a_reads+=1
     if a_reads==2:
      hold_a.set();await release_a.wait()
    data={'thread':row,'messages':[dict(id=tid,role='VISITOR',body='متن مخصوص '+row['visitorName'],createdAt='2026-12-01T10:00:00Z')]}
   elif view=='reviews':
    data={'items':[dict(id=1,status='PENDING',body='دیدگاه درانتظار نمونه',product=dict(name='عطر نمونه')),dict(id=2,status='APPROVED',body='دیدگاه منتشر نمونه',product=dict(name='عطر دوم'))]}
   elif view=='faq':
    data={'items':[dict(id=1,question='شرایط ارسال سفارش چیست؟',answer='ارسال یک روزه'),dict(id=2,question='نحوه پرداخت آنلاین چیست؟',answer='درگاه بانکی')]}
   else: data={'item':None}
   await route.fulfill(json=data)
  await page.route('**/api/v1/admin/engagement?*',mock)
  await page.route('**/api/v1/admin/engagement',mock)
  await page.route('**/api/v1/admin/customer-club?*',lambda route:route.fulfill(json={'items':[dict(mobile='09000000001',name='مشتری نمونه',purchaseCount=12,totalSpent=1024430,lastPurchaseAt='2026-12-01T10:00:00Z',registered=True,rank=1)],'total':1,'page':1,'limit':20,'summary':{'customers':1,'paidCustomers':1,'paidOrders':12,'totalPaid':1024430}}))
  await page.goto(base+'/admin/support',wait_until='domcontentloaded',timeout=65000)
  alpha=page.get_by_role('button',name='آزمایش آلفا',exact=False)
  beta=page.get_by_role('button',name='آزمایش بتا',exact=False)
  await alpha.wait_for(timeout=20000);await alpha.click()
  await page.get_by_text('متن مخصوص آزمایش آلفا',exact=True).wait_for()
  assert not await page.get_by_role('heading',name='صندوق گفتگوها').is_visible()
  draft=page.get_by_role('textbox',name='متن پاسخ')
  await draft.fill('پیش‌نویس آلفا')
  await asyncio.wait_for(hold_a.wait(),10)
  await page.get_by_role('button',name='صندوق',exact=True).click();await beta.click()
  await page.get_by_text('متن مخصوص آزمایش بتا',exact=True).wait_for()
  assert await draft.input_value()==''
  await draft.fill('پیش‌نویس بتا'); release_a.set()
  await page.wait_for_timeout(200)
  assert await page.get_by_role('heading',name='آزمایش بتا').is_visible()
  assert await draft.input_value()=='پیش‌نویس بتا'
  await page.get_by_role('button',name='صندوق',exact=True).click();await alpha.click()
  await page.get_by_text('متن مخصوص آزمایش آلفا',exact=True).wait_for()
  assert await draft.input_value()=='پیش‌نویس آلفا'
  await page.get_by_role('button',name='ارسال پاسخ').click()
  await asyncio.wait_for(hold_send.wait(),5)
  await page.get_by_role('button',name='صندوق',exact=True).click();await beta.click()
  await page.get_by_text('متن مخصوص آزمایش بتا',exact=True).wait_for()
  release_send.set();await page.wait_for_timeout(200)
  assert posted==[{'action':'chatReply','body':'پیش‌نویس آلفا','id':'11'}],posted
  assert await page.get_by_role('heading',name='آزمایش بتا').is_visible()
  assert await draft.input_value()=='پیش‌نویس بتا'
  assert await page.locator('.eng-chat-conversation form').evaluate('(form)=>getComputedStyle(form).position')=='sticky'
  print('PASS 390px support: isolated drafts, delayed poll cannot reselect, delayed mock send stays assigned to original customer and preserves active draft')
  await page.goto(base+'/admin/reviews',wait_until='domcontentloaded',timeout=65000)
  await page.get_by_text('دیدگاه درانتظار نمونه',exact=True).wait_for()
  assert not await page.get_by_text('دیدگاه منتشر نمونه',exact=True).is_visible()
  await page.get_by_role('button',name='منتشرشده',exact=True).click()
  await page.get_by_text('دیدگاه منتشر نمونه',exact=True).wait_for()
  assert not await page.get_by_role('textbox',name='پاسخ مدیر').is_visible()
  await page.get_by_text('پاسخ و مدیریت دیدگاه',exact=True).click()
  await page.get_by_role('textbox',name='پاسخ مدیر').wait_for()
  print('PASS reviews: pending first, clear filtering, expand moderation')
  await page.goto(base+'/admin/faq',wait_until='domcontentloaded',timeout=65000)
  await page.get_by_text('شرایط ارسال سفارش چیست؟',exact=True).wait_for()
  await page.get_by_role('searchbox').fill('درگاه')
  assert not await page.get_by_text('شرایط ارسال سفارش چیست؟',exact=True).is_visible()
  await page.get_by_text('نحوه پرداخت آنلاین چیست؟',exact=True).click()
  assert await page.get_by_role('textbox',name='پاسخ متنی').input_value()=='درگاه بانکی'
  print('PASS FAQ: matching within answers and expandable answer editor')
  await page.goto(base+'/admin/customers',wait_until='domcontentloaded',timeout=65000)
  await page.locator('.fst-customer-person summary').wait_for()
  assert not await page.locator('.fst-customer-person dd').first.is_visible()
  await page.locator('.fst-customer-person summary').click()
  assert await page.locator('.fst-customer-person dd').first.is_visible()
  print('PASS customers: compact card with contact and date kept available')
  await browser.close()
asyncio.run(main())
