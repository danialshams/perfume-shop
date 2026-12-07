import assert from "node:assert/strict";
import postgres from "postgres";
const base="http://127.0.0.1:3211";
const url=process.env.DATABASE_URL||"";
if(process.env.CI!=="true"||process.env.FERTINI_PG_TEST!=="isolated-disposable"||!url.includes("127.0.0.1:5432/fertini_ci")) {
 throw Error("Never run FERTINI HTTP integration tests outside disposable PostgreSQL CI");
}
const sql=postgres(url,{max:1});
const mail="ci-fertini-admin@example.invalid",password="ci-not-a-real-password-2026";
try{
 const setupPage=await fetch(base+"/admin/setup",{redirect:"manual"});
 assert.equal(setupPage.status,200,"First owner setup must not redirect to admin login");
 const setupBody={full_name:"CI FERTINI",email:mail,password,setup_code:process.env.FERTINI_BOOTSTRAP_TOKEN};
 const setup=await fetch(base+"/api/v1/admin/initialize",{
  method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(setupBody),
 });
 assert.equal(setup.status,201,"One-time first owner setup failed: "+await setup.text());
 const duplicate=await fetch(base+"/api/v1/admin/initialize",{
  method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(setupBody),
 });
 assert.equal(duplicate.status,409,"First owner setup must not run twice");
 const read=async(path,init)=>fetch(base+path,init);
 const home=await read("/");
 assert.equal(home.status,200,"Home must render with active PostgreSQL catalog");
 // Search Console requires the *exact* HTML file, and it must remain public after verification.
 const verificationFile=await read("/google6d68355c33f96d32.html");
 assert.equal(verificationFile.status,200,"Google ownership HTML file must be publicly available");
 assert.equal(await verificationFile.text(),"google-site-verification: google6d68355c33f96d32.html",
  "Search Console ownership file must contain the exact Google-provided token without modifications");
 const oldVerification=await read("/487910412.txt");
 assert.equal(oldVerification.status,404,"Obsolete eNamad ownership file must be removed");
 const html=await home.text();
 assert.ok(html.includes("FERTINI"),"Homepage should display showroom branding");
 const title=html.match(/<title>([^<]*)<\/title>/i)?.[1]||"";
 assert.ok(!title.includes("487910412"),"Obsolete eNamad code must not remain in homepage title");
 assert.equal(title,"124886476","Temporary eNamad homepage title must match current ownership token");
 const currentVerification=await read("/124886476.txt");
 assert.equal(currentVerification.status,200,"Current eNamad ownership file must be publicly available");
 assert.equal(await currentVerification.text(),"","eNamad ownership file must be empty");
 const head=html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1]||"";
 assert.match(head,/<meta\s+name=["']enamad["']\s+content=["']124886476["']\s*\/?\s*>/i,"Current eNamad meta tag must appear in the HTML head");
 assert.doesNotMatch(html,/<meta[^>]*name=["']enamad["'][^>]*content=["']487910412["']/i,"Obsolete eNamad meta tag must stay removed");
 const products=await read("/api/v1/products?limit=20&page=1");
 assert.equal(products.status,200,"Public product API failed: "+products.status);
 const catalog=await products.json();
 assert.equal(catalog.success,true);
 assert.equal(catalog.data?.items?.length,12,"Catalog should list 12 active demo products");
 const login=await read("/api/v1/auth/login",{
  method:"POST",headers:{"Content-Type":"application/json"},
  body:JSON.stringify({email:mail,password}),
 });
 assert.equal(login.status,200,"Admin login failed: "+await login.text());
 const cookies=login.headers.get("set-cookie")||"";
 const token=cookies.match(/admin_access_token=[^;]+/);
 assert.ok(token,"Admin session cookie was not issued");
 const auth={cookie:token[0]};
 // An actual login must work on the NEXT server-side document request.
 // Previously the API returned 200 and the browser navigated straight back
 // to /admin/login; the existing suite only exercised other admin APIs.
 const loggedInMe=await read("/api/v1/auth/me",{headers:auth});
 const loggedInJson=await loggedInMe.json();
 assert.equal(loggedInMe.status,200,
  "Admin auth cookie must survive a second request: "+JSON.stringify(loggedInJson));
 assert.equal(loggedInJson.data?.role,"ADMIN","Login session must have ADMIN role");
 const protectedPage=await read("/admin/dashboard",{headers:auth,redirect:"manual"});
 assert.equal(protectedPage.status,200,
  "Authenticated admin dashboard must not redirect back to login: "+protectedPage.status);
 const protectedHtml=await protectedPage.text();
 assert.ok(protectedHtml.includes("نمای کلی فروشگاه") &&
  !protectedPage.headers.get("location")?.includes("/admin/login"),
  "Admin dashboard did not recognize the new session cookie");

 // Legacy coupon API must NOT treat the Promise from requireAdmin as authorization.
 for(const [method,path] of [
  ["GET","/api/v1/coupons"],["POST","/api/v1/coupons/create"],
  ["PATCH","/api/v1/coupons?id=1"],["DELETE","/api/v1/coupons?id=1"],
 ]){
  const deniedCoupon=await read(path,{
   method,headers:{"Content-Type":"application/json"},
   ...(["POST","PATCH"].includes(method)?{body:JSON.stringify({})}:{})
  });
  assert.equal(deniedCoupon.status,401,"Unauthorized coupon "+method+" must be denied before processing");
 }
 const couponsAuthenticated=await read("/api/v1/coupons",{headers:auth});
 assert.equal(couponsAuthenticated.status,200,"Authenticated admin should list coupons");


 // Verify protected admin features using a real login, not an unrestricted demo user.
 const anon=await read("/api/v1/admin/engagement?view=threads");
 assert.equal(anon.status,403,"Unauthenticated visitors cannot inspect customer conversations");
 for(const path of ["/api/v1/admin/engagement?view=threads","/api/v1/admin/engagement?view=reviews",
  "/api/v1/admin/engagement?view=faq","/api/v1/admin/engagement?view=settings",
  "/api/v1/admin/records/customers","/api/v1/admin/records/coupons",
  "/api/v1/admin/records/payments","/api/v1/orders"]){
  const r=await read(path,{headers:auth});assert.equal(r.status,200,"Admin read "+path+": "+await r.text());
 }
 const guest=await read("/api/v1/engagement",{method:"POST",headers:{"Content-Type":"application/json"},
  body:JSON.stringify({action:"start",name:"CI customer",subject:"مشاوره محصول"})});
 assert.equal(guest.status,201,"Customer chat start should succeed");
 const {threadId,token:guestToken}=await guest.json();
 const msg=await read("/api/v1/engagement",{method:"POST",
  headers:{"Content-Type":"application/json","x-support-token":guestToken},
  body:JSON.stringify({action:"message",threadId,message:"سلام، من درباره عطر سؤال دارم"})});
 assert.equal(msg.status,201);
 const thread=await read("/api/v1/admin/engagement?view=thread&id="+threadId,{headers:auth});
 assert.equal(thread.status,200);
 const browserHeaders={...auth,"Content-Type":"application/json","Sec-Fetch-Site":"same-origin",Origin:"https://fertiniperfume.com"};
 const adminReply=await read("/api/v1/admin/engagement",{method:"POST",headers:browserHeaders,
  body:JSON.stringify({action:"chatReply",id:threadId,body:"سلام، به فرتینی خوش آمدید"})});
 assert.equal(adminReply.status,200,"A logged-in admin must reply behind reverse proxy: "+await adminReply.text());
 const guestView=await read("/api/v1/engagement?type=messages&threadId="+threadId,{headers:{"x-support-token":guestToken}});
 assert.ok((await guestView.json()).messages.some(x=>x.role==="ADMIN"&&x.body.includes("فرتینی")),"Admin reply must reach customer");
 const blocked=await read("/api/v1/admin/engagement",{method:"POST",
  headers:{...auth,"Content-Type":"application/json","Sec-Fetch-Site":"cross-site",Origin:"https://attacker.invalid"},
  body:JSON.stringify({action:"chatReply",id:threadId,body:"blocked"})});
 assert.equal(blocked.status,403,"Cross-site writes must be rejected");
 assert.match((await blocked.json()).error,/مبدأ/);
 const deniedAnonReply=await read("/api/v1/admin/engagement",{method:"POST",
  headers:{"Content-Type":"application/json","Sec-Fetch-Site":"same-origin"},
  body:JSON.stringify({action:"chatReply",id:threadId,body:"blocked"})});
 assert.equal(deniedAnonReply.status,403,"Same-origin metadata cannot replace admin authentication");
 const proxyReply=await read("/api/v1/admin/engagement",{method:"POST",
  headers:{...auth,"Content-Type":"application/json",Origin:"https://fertiniperfume.com","x-forwarded-host":"fertiniperfume.com"},
  body:JSON.stringify({action:"chatReply",id:threadId,body:"پاسخ پشت پراکسی"})});
 assert.equal(proxyReply.status,200,"Older browser origin check must support proxy external host");
 const close=await read("/api/v1/admin/engagement",{method:"POST",headers:browserHeaders,
  body:JSON.stringify({action:"chatStatus",id:threadId,status:"CLOSED"})});
 assert.equal(close.status,200,"Closing conversation must work");
 const faq=await read("/api/v1/admin/engagement",{method:"POST",headers:browserHeaders,
  body:JSON.stringify({action:"faqCreate",question:"چگونه بهترین رایحه را انتخاب کنیم؟",answer:"گروه بویایی را بررسی کنید."})});
 assert.equal(faq.status,201,"Creating FAQ must work");
 const publicFaq=await read("/api/v1/engagement?type=faq");
 assert.ok((await publicFaq.json()).items.some(x=>x.question==="چگونه بهترین رایحه را انتخاب کنیم؟"),"Published FAQ must reach public store");
 const coupon=await read("/api/v1/admin/records/coupons",{method:"POST",headers:browserHeaders,
  body:JSON.stringify({code:"CI-SUPPORT-10",discount_type:"PERCENT",discount_value:10,title:"CI coupon"})});
 assert.equal(coupon.status,201,"Creating coupon must work");
 const couponId=(await coupon.json()).id;
 const couponChange=await read("/api/v1/admin/records/coupons",{method:"PATCH",headers:browserHeaders,
  body:JSON.stringify({id:couponId,status:"INACTIVE"})});
 assert.equal(couponChange.status,200,"Updating coupon must work");


 const preflight=await read("/api/v1/admin/media-upload/start",{
   method:"POST",headers:{...auth,"Content-Type":"application/json"},
   body:JSON.stringify({kind:"image",name:"qa.jpg",type:"image/jpeg",size:16}),
 });
 assert.equal(preflight.status,200,"authenticated local media preflight failed: "+await preflight.text());
 const formImage=new FormData();
 formImage.append("file",new Blob([Uint8Array.of(255,216,255,224,0,0,0,0,0,0,0,0,0,0,0,0)],{type:"image/jpeg"}),"qa.jpg");
 const imageUpload=await read("/api/v1/uploads/products",{
   method:"POST",headers:auth,body:formImage,
 });
 const imageUploadBody=await imageUpload.text();
 assert.equal(imageUpload.status,201,"authenticated product image upload failed: "+imageUploadBody);
 const imageData=JSON.parse(imageUploadBody);
 const imagePath=imageData.data?.url;
 assert.match(imagePath,/^\/api\/v1\/media\/products\/[0-9a-f-]{36}\.jpg$/);
 const imageRead=await read(imagePath);
 assert.equal(imageRead.status,200,"uploaded product image not publicly readable");
 assert.equal(imageRead.headers.get("content-type"),"image/jpeg");

 const formVoice=new FormData();
 formVoice.append("file",new Blob([Uint8Array.of(73,68,51,4,0,0,0,0,0,0,0,0,0,0,0,0)],{type:"audio/mpeg"}),"qa.mp3");
 const voiceUpload=await read("/api/v1/uploads/products/voice",{
   method:"POST",headers:auth,body:formVoice,
 });
 const voiceUploadBody=await voiceUpload.text();
 assert.equal(voiceUpload.status,201,"authenticated product voice upload failed: "+voiceUploadBody);
 const voiceData=JSON.parse(voiceUploadBody);
 assert.match(voiceData.data?.url,/^\/api\/v1\/media\/products\/voices\/[0-9a-f-]{36}\.mp3$/);
 assert.equal((await read(voiceData.data.url)).status,200,"uploaded voice not publicly readable");

 const result=await read("/api/v1/admin/content",{headers:auth});
 assert.equal(result.status,200,"Admin studio API denied or database error");
 const data=await result.json();
 assert.equal(data.source,"database");
 assert.equal(data.products.length,12);
 assert.equal(data.content.bestsellerIds.length,6);
 const updated={...data.content,bestsellerTitle:"محصولات منتخب آزمایش PostgreSQL",
   latestTitle:"جدیدترین‌ها از پنل",footerCaption:"فوتر متصل به دیتابیس",
   heroSlides:data.content.heroSlides.slice(0,2).map((slide,index)=>({
     ...slide,alt:index===0?"FERTINI FIRST ADMIN EDIT":"FERTINI SECOND ADMIN EDIT"
   })),sectionOrder:["latest","bestsellers","families"]};
 const save=await read("/api/v1/admin/content",{
  method:"PUT",headers:{...auth,"Content-Type":"application/json"},
  body:JSON.stringify(updated),
 });
 assert.equal(save.status,200,"Homepage save API failed: "+await save.text());
 const after=await read("/api/v1/admin/content",{headers:auth});
 const reloaded=await after.json();
 assert.equal(reloaded.content.bestsellerTitle,updated.bestsellerTitle,"Homepage setting was not persisted");

// Store management features use the existing persisted storefront JSON without a schema migration.
 const settingsRead=await read("/api/v1/admin/store-settings",{headers:auth});
 assert.equal(settingsRead.status,200,"Admin store settings must be readable");
 const settings=await settingsRead.json();
 assert.ok(Array.isArray(settings.products)&&settings.products.length>0);
 const campaign={
  id:"ci-active-campaign",title:"CI Campaign",description:"QA discount banner",
  banner:"/fertini/hero-01.svg",
  startsAt:new Date(Date.now()-86400000).toISOString(),
  endsAt:new Date(Date.now()+86400000).toISOString(),
  discountPercent:15,enabled:true,productIds:[settings.products[0].id],
 };
 const campaignWrite=await read("/api/v1/admin/store-settings",{
  method:"PUT",headers:{...auth,"Content-Type":"application/json"},
  body:JSON.stringify({kind:"campaigns",value:[campaign]})
 });
 assert.equal(campaignWrite.status,200,"Campaign save API failed: "+await campaignWrite.text());
 const promoHome=await (await read("/")).text();
 assert.ok(promoHome.includes("CI Campaign"),"Scheduled campaign banner must appear on the homepage");
 const shippingWrite=await read("/api/v1/admin/store-settings",{
  method:"PUT",headers:{...auth,"Content-Type":"application/json"},
  body:JSON.stringify({kind:"shipping",value:[{id:"ci-standard",name:"ارسال آزمایشی",description:"ارسال مخصوص CI",
   estimatedDays:"۲ روز کاری",cost:12000,enabled:true}]})
 });
 assert.equal(shippingWrite.status,200,"Shipping settings must save");
 assert.ok((await (await read("/shipping")).text()).includes("ارسال آزمایشی"),"Public delivery page must read admin settings");
 const musicWrite=await read("/api/v1/admin/store-settings",{
  method:"PUT",headers:{...auth,"Content-Type":"application/json"},
  body:JSON.stringify({kind:"music",value:{enabled:false,audioUrl:"/audio/luxury-piano.mp3"}})
 });
 assert.equal(musicWrite.status,200,"Music settings must save");
 const settingsAfter=await (await read("/api/v1/admin/store-settings",{headers:auth})).json();
 assert.equal(settingsAfter.music.enabled,false,"Music setting must persist");
 assert.equal(settingsAfter.campaigns[0].title,"CI Campaign","Campaign must persist");


 const seoGet=await read("/api/v1/admin/seo",{headers:auth});
 assert.equal(seoGet.status,200,"authenticated SEO dashboard should be available");
 const seoBefore=await seoGet.json();
 assert.equal(seoBefore.seo.siteUrl,"https://fertiniperfume.com");
 const seoNext={...seoBefore.seo,homepageTitle:"فرتینی | تنظیمات سئو تست شد",
   homepageDescription:"توضیحات آزمایشی برای بررسی ذخیره واقعی سئوی فرتینی از طریق PostgreSQL و نمایش در نتیجه جستجوی گوگل.",
   googleVerification:"ci-search-console-token", pages:{
     ...seoBefore.seo.pages,"/":{title:"SEO FERTINI QA Homepage",
       description:"توضیح تستی مخصوص صفحه اصلی فرتینی جهت بررسی سئوی اختصاصی و داده‌های سایت.",
       noindex:false,noarchive:false,imageUrl:"",imageAlt:"",canonical:""}
   }};
 const seoSave=await read("/api/v1/admin/seo",{method:"PUT",
   headers:{...auth,"Content-Type":"application/json"},body:JSON.stringify(seoNext)});
 const seoSaveBody=await seoSave.text();
 assert.equal(seoSave.status,200,"SEO save failed "+seoSaveBody);
 const seoSaved=await read("/api/v1/admin/seo",{headers:auth});
 assert.equal((await seoSaved.json()).seo.googleVerification,"ci-search-console-token");
 const homeSeoHtml=await (await read("/")).text();
 assert.ok(homeSeoHtml.includes("SEO FERTINI QA Homepage"),"SEO title must be used in real homepage metadata");
 assert.ok(homeSeoHtml.includes("ci-search-console-token"),"Search Console verification must render in metadata");
 const robotsSeo=await (await read("/robots.txt")).text();
 assert.ok(robotsSeo.includes("sitemap.xml"),"robots.txt must expose sitemap when enabled");
 const mapSeo=await (await read("/sitemap.xml")).text();
 assert.ok(mapSeo.includes("fertiniperfume.com"),"sitemap must use configured domain");

 const renderedHome=await read("/");
 assert.equal(renderedHome.status,200);
 const renderedHtml=await renderedHome.text();
 for(const expected of [updated.bestsellerTitle,updated.latestTitle,updated.footerCaption,updated.heroSlides[0].alt]){
   assert.ok(renderedHtml.includes(expected),"Homepage must reflect saved admin content: "+expected);
 }
 assert.ok(renderedHtml.indexOf(updated.latestTitle)<renderedHtml.indexOf(updated.bestsellerTitle),
   "Homepage must respect saved section order");
 const invalid={...updated,bestsellerIds:["db:999999999"]};
 const denied=await read("/api/v1/admin/content",{
  method:"PUT",headers:{...auth,"Content-Type":"application/json"},
  body:JSON.stringify(invalid),
 });
 assert.equal(denied.status,422,"Cannot allow product IDs that are not published");
 const overview=await read("/api/v1/admin/overview",{headers:auth});
 assert.equal(overview.status,200,"Dashboard SQL should work against PostgreSQL");
 const stats=await overview.json();
 assert.equal(stats.products,12);
 const health=await read("/api/v1/admin/health",{headers:auth});
 assert.equal(health.status,200,"PostgreSQL health endpoint failed");
 assert.equal((await health.json()).connected,true);
 const bell=await read("/api/v1/notifications",{headers:auth});
 assert.equal(bell.status,200,"Notifications should read PostgreSQL database");
 const notices=await bell.json();
 assert.ok(notices.unread_count>=2,"New chat and visitor message should increment the admin bell");
 assert.ok(notices.items.some(n=>n.type==="chat_started"),"New chat start must appear in notification history");
 assert.ok(notices.items.some(n=>n.type==="chat_message"),"Visitor message must appear in notification history");

 const [family]=await sql.unsafe("SELECT id FROM scent_families WHERE slug='woody'");
 const cats=await sql.unsafe("SELECT id,slug FROM categories WHERE slug IN ('fertini-woody','fertini-floral')");
 const parent=Number(cats.find(x=>x.slug==="fertini-woody").id);
 const child=Number(cats.find(x=>x.slug==="fertini-floral").id);
 const body={name:"FERTINI QA",slug:"fertini-ci-qa",type:"SINGLE",status:"DRAFT",
  scent_family_id:Number(family.id),category_id:child,parent_category_id:parent,
  category_links:[{parent_id:parent,child_id:child}],images:[],
  variants:[{volume_ml:75,price:190000,stock_qty:4,is_active:true}]};
 const creation=await read("/api/v1/products",{method:"POST",
  headers:{...auth,"Content-Type":"application/json"},body:JSON.stringify(body)});
 const creationPayload=await creation.text();
 assert.equal(creation.status,201,"product create failed "+creationPayload);
 const record=JSON.parse(creationPayload);
 const id=Number(record.data?.id);
 assert.ok(id>0);

 const noCategory={name:"FERTINI QA Without Category",type:"SINGLE",status:"DRAFT",
   category_links:[],category_id:null,parent_category_id:null,
   scent_family_id:null,new_scent_family:{name:"CI Crisp New Scent",image_url:""},
   voice_file:"",images:[{image_url:imagePath,is_main:true}],
   variants:[{volume_ml:50,price:125000,stock_qty:2,is_active:true,images:[]}]};
 const noCatResponse=await read("/api/v1/products",{method:"POST",
   headers:{...auth,"Content-Type":"application/json"},body:JSON.stringify(noCategory)});
 const noCatBody=await noCatResponse.text();
 assert.equal(noCatResponse.status,201,"Product form must accept optional category and text-only scent family: "+noCatBody);
 const noCatItem=JSON.parse(noCatBody);
 assert.ok(Number(noCatItem.data?.id)>0);
 const [scentRow]=await sql.unsafe("SELECT name,image_url FROM scent_families WHERE name=$1",["CI Crisp New Scent"]);
 assert.equal(scentRow.image_url,"","A new scent family must not require an image");
 const uploadedProduct=await read("/api/v1/products/"+noCatItem.data.id,{headers:auth});
 assert.equal(uploadedProduct.status,200,"Admin can re-open newly created product");

 assert.equal((await read("/api/v1/products/"+id)).status,200,"Product should publish immediately even if client requests DRAFT");
 const [publishedRow]=await sql.unsafe("SELECT status,scent_family_id,category_id FROM products WHERE id=$1",[id]);
 assert.equal(publishedRow.status,"ACTIVE");
 assert.equal(Number(publishedRow.scent_family_id),Number(family.id));
 assert.equal(Number(publishedRow.category_id),child);
 const update=await read("/api/v1/products/"+id,{method:"PUT",
  headers:{...auth,"Content-Type":"application/json"},
  body:JSON.stringify({name:"FERTINI QA published"})});
 assert.equal(update.status,200,"product edit failed "+await update.text());
 const [editedRow]=await sql.unsafe("SELECT status,scent_family_id,category_id FROM products WHERE id=$1",[id]);
 assert.equal(editedRow.status,"ACTIVE");
 assert.equal(Number(editedRow.scent_family_id),Number(family.id),"Partial edit must preserve perfume family");
 assert.equal(Number(editedRow.category_id),child,"Partial edit must preserve category");
 assert.equal((await read("/api/v1/products/"+id)).status,200);
 const visible=await read("/api/v1/admin/content",{headers:auth});
 assert.equal(visible.status,200);
 const visibleCatalog=await visible.json();
 const newlyPublished=visibleCatalog.products.find(x=>x.numericId===id);
 assert.ok(newlyPublished,"Published product must appear in the homepage editor");
 assert.equal(newlyPublished.price,190000,"Homepage price must use the same active variant as the product");
 const [familyInfo]=await sql.unsafe("SELECT name FROM scent_families WHERE id=$1",[Number(family.id)]);
 assert.equal(newlyPublished.subtitle,familyInfo.name,"Homepage scent name must match selected scent family");
 const selected={...visibleCatalog.content,bestsellerIds:["db:"+id]};
 const chosen=await read("/api/v1/admin/content",{method:"PUT",
   headers:{...auth,"Content-Type":"application/json"},body:JSON.stringify(selected)});
 assert.equal(chosen.status,200,"Newly published product must be selectable in admin");
 const productHome=await read("/");
 assert.equal(productHome.status,200);
 const productHtml=await productHome.text();
 assert.ok(productHtml.includes("FERTINI QA published"),"Published product should render on homepage");
 assert.ok(productHtml.includes("/products/"+id),"Home links to its real database product");
 const [variant]=await sql.unsafe("SELECT id FROM product_variants WHERE product_id=$1",[id]);
 const cart=await read("/api/v1/cart/items",{method:"POST",
  headers:{"Content-Type":"application/json"},body:JSON.stringify({variant_id:Number(variant.id),quantity:1})});
 assert.equal(cart.status,200,"cart add failed "+await cart.text());
 const guestCartToken=(cart.headers.get("set-cookie")||"").match(/cart_token=[^;]+/);
 assert.ok(guestCartToken);
 const cartRead=await read("/api/v1/cart",{headers:{cookie:guestCartToken[0]}});
 const cartPayload=await cartRead.text();
 assert.equal(cartRead.status,200,"cart read failed "+cartPayload);
 const cartJson=JSON.parse(cartPayload);
 assert.equal(cartJson.data?.items?.length,1);
 // Editing the hero and headings must work even before publishing any products.
 await sql.unsafe("UPDATE products SET status='DRAFT'");
 const empty=await read("/api/v1/admin/content",{headers:auth});
 assert.equal(empty.status,200);
 const state=await empty.json();
 assert.equal(state.products.length,0);
 assert.deepEqual(state.content.bestsellerIds,[]);
 assert.deepEqual(state.content.latestIds,[]);
 const copy={...state.content,bestsellerTitle:"هیرو و متن‌ها بدون محصول"};
 const saveEmpty=await read("/api/v1/admin/content",{
   method:"PUT",headers:{...auth,"Content-Type":"application/json"},body:JSON.stringify(copy)});
 assert.equal(saveEmpty.status,200,"Empty catalog should still permit homepage editing");
 const emptyHome=await read("/");
 assert.equal(emptyHome.status,200);
 const emptyHtml=await emptyHome.text();
 assert.ok(emptyHtml.includes(copy.bestsellerTitle));
 assert.ok(!emptyHtml.includes("FERTINI QA published"),"Draft products must be hidden");
 const afterContentSeo=await read("/api/v1/admin/seo",{headers:auth});
 assert.equal((await afterContentSeo.json()).seo.homepageTitle,"فرتینی | تنظیمات سئو تست شد","Homepage editor must preserve SEO data");

 const [dbRow]=await sql.unsafe("SELECT content_json FROM storefront_content WHERE id=1");
 assert.equal(JSON.parse(dbRow.content_json).bestsellerTitle,copy.bestsellerTitle);
 // The editorial importer is a REAL authenticated DB operation, not a
 // build-time data seed. Verify access control, zero stock and repeat safety
 // against the isolated disposable PostgreSQL test database.
 const importUrl="/api/v1/admin/editorial-import";
 // CI uses an explicit loopback-only exception in the isolated PostgreSQL
 // environment. Production retains its configured canonical HTTPS origin.
 const importOrigin=base;
 const importHeaders={...auth,Origin:importOrigin,"Content-Type":"application/json"};
 const deniedImport=await read(importUrl,{method:"POST",
  headers:{Origin:importOrigin,"Content-Type":"application/json"},
  body:JSON.stringify({confirm:true})});
 assert.equal(deniedImport.status,401,"Anonymous visitors must never import editorial products");
 const csrfImport=await read(importUrl,{method:"POST",
  headers:{...auth,"Content-Type":"application/json"},
  body:JSON.stringify({confirm:true})});
 assert.equal(csrfImport.status,403,"Cross-origin/Origin-less import must be rejected");
 const unconfirmed=await read(importUrl,{method:"POST",headers:importHeaders,
  body:JSON.stringify({confirm:false})});
 assert.equal(unconfirmed.status,400,"Explicit admin confirmation required");
 const firstImport=await read(importUrl,{method:"POST",headers:importHeaders,
  body:JSON.stringify({confirm:true})});
 const firstBody=await firstImport.text();
 assert.equal(firstImport.status,200,"Admin gallery import failed: "+firstBody);
 const registered=JSON.parse(firstBody);
 assert.equal(registered.created.length,6,"All six real products must register in the DB");
 assert.equal(registered.stock,"zero","Imported concept items may not have invented stock");
 const [editorialCount]=await sql.unsafe(
  "SELECT COUNT(*)::integer AS count FROM products WHERE slug LIKE 'fertini-editorial-%' AND status='ACTIVE'");
 assert.equal(Number(editorialCount.count),6,"One product per stable editorial slug");
 const importedLinks=await sql.unsafe(
  "SELECT p.slug,p.name,p.scent_family_id,p.status,pi.image_url,pv.stock_qty FROM products p "+
  "JOIN product_images pi ON pi.product_id=p.id AND pi.is_main=1 "+
  "JOIN product_variants pv ON pv.product_id=p.id "+
  "WHERE p.slug LIKE 'fertini-editorial-%' ORDER BY p.slug");
 assert.equal(importedLinks.length,6);
 assert.ok(importedLinks.every(p=>Number(p.scent_family_id)>0 &&
  Number(p.stock_qty)===0 &&
  String(p.image_url).startsWith("/api/v1/editorial/product-") &&
  String(p.image_url).endsWith(".webp")),"DB records must have correct WebP, family and zero stock");
 const repeatImport=await read(importUrl,{method:"POST",headers:importHeaders,
  body:JSON.stringify({confirm:true})});
 assert.equal(repeatImport.status,200);
 const repeatBody=await repeatImport.json();
 assert.equal(repeatBody.created.length,0,"Repeated import must be idempotent");
 assert.equal(repeatBody.skipped.length,6);
 const publishedImport=await read("/api/v1/products?limit=20&page=1");
 const publishedBody=await publishedImport.json();
 assert.ok(publishedBody.data.items.some(p=>p.slug==="fertini-editorial-roselia"),
   "Imported products must be visible to the storefront");

 // Generic 100+ perfume CSV/JSON import: preview has no writes, repeated
 // SKUs become grouped sizes and a retry does not duplicate DB inventory.
 const bulkUrl="/api/v1/admin/product-bulk-import";
 const bulkHeaders={...auth,Origin:base,"Content-Type":"application/json"};
 const basic=(sku,volume)=>({sku,name:"عطر تست گروهی",group:"چوبی و سدر",
  type:"GROUPED",volume_ml:volume,price:volume*4100,discount_price:null,stock_qty:2,
  images:[imagePath],main_image:imagePath,description:"تست ورود گروهی",is_best_seller:false});
 const bulkRows=[basic("fertini-bulk-ci",50),basic("fertini-bulk-ci",100)];
 const anonymousBulk=await read(bulkUrl,{method:"POST",headers:{Origin:base,"Content-Type":"application/json"},
  body:JSON.stringify({rows:bulkRows,action:"preview",existing:"skip"})});
 assert.equal(anonymousBulk.status,401,"Bulk catalogue must require an actual administrator");
 const preview=await read(bulkUrl,{method:"POST",headers:bulkHeaders,
  body:JSON.stringify({rows:bulkRows,action:"preview",existing:"skip"})});
 assert.equal(preview.status,200,"Bulk preview must validate before saving: "+await preview.text().catch(()=>"?"));
 const [beforeBulk]=await sql.unsafe("SELECT COUNT(*)::integer AS total FROM products WHERE slug='fertini-bulk-ci'");
 assert.equal(Number(beforeBulk.total),0,"Preview may not mutate production tables");
 const applyBulk=await read(bulkUrl,{method:"POST",headers:bulkHeaders,
  body:JSON.stringify({rows:bulkRows,action:"import",existing:"skip",confirm:true})});
 const applyResult=await applyBulk.json();
 assert.equal(applyBulk.status,200,"Bulk insert failed "+JSON.stringify(applyResult));
 assert.deepEqual(applyResult.created,["fertini-bulk-ci"]);
 const importedVolumes=await sql.unsafe(
  "SELECT v.volume_ml, v.stock_qty, v.price FROM product_variants v JOIN products p ON p.id=v.product_id WHERE p.slug='fertini-bulk-ci' ORDER BY v.volume_ml");
 assert.deepEqual(importedVolumes.map(x=>Number(x.volume_ml)),[50,100]);
 const applyBulkAgain=await read(bulkUrl,{method:"POST",headers:bulkHeaders,
  body:JSON.stringify({rows:bulkRows,action:"import",existing:"skip",confirm:true})});
 assert.equal(applyBulkAgain.status,200);
 const repeatedBulk=await applyBulkAgain.json();
 assert.deepEqual(repeatedBulk.skipped,["fertini-bulk-ci"],"Importing twice must not duplicate products");
 const invalidBulk=await read(bulkUrl,{method:"POST",headers:bulkHeaders,
  body:JSON.stringify({rows:[{...basic("ci-invalid",50),discount_price:9999999999}],action:"import",existing:"skip",confirm:true})});
 assert.equal(invalidBulk.status,422,"Higher discounted price must be rejected before DB mutation");

 // Paid orders are ranked by actual total and order count, normalized by
 // mobile number, without any arbitrary points system.
 const orderSpecs=[
  ["ci-club-a","+989121111111",500000],["ci-club-b","09121111111",1000000],
  ["ci-club-c","09129999999",2000000],["ci-club-cancelled","09120000000",9000000],
 ];
 for(const [number,phone,amount] of orderSpecs){
  await sql.unsafe("INSERT INTO orders (order_number,customer_name,customer_phone,status,payment_status,shipping_province,shipping_city,shipping_address,total_amount) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)",
   [number,"مشتری باشگاه تست",phone,number==="ci-club-cancelled"?"CANCELLED":"PROCESSING",
    "PAID","تهران","تهران","آدرس تست",amount]);
 }
 const club=await read("/api/v1/admin/customer-club?page=1&limit=100",{headers:auth});
 assert.equal(club.status,200,"Real customer club must be accessible to authenticated admin");
 const clubBody=await club.json();
 const merged=clubBody.items.find(x=>x.mobile==="09121111111");
 assert.ok(merged&&merged.purchaseCount===2&&merged.totalSpent===1500000,
  "Mobile normalization should merge the same buyer's paid orders");
 assert.ok(!clubBody.items.some(x=>x.mobile==="09120000000"&&x.purchaseCount>0),
  "Cancelled orders must not increase club purchase totals");
 assert.ok(!("points" in merged),"The club does not calculate points");

 console.log("POSTGRES LIVE HTTP SUCCESS: catalog, admin login, homepage save/read, invalid ID, overview, health, notifications.");
}finally{await sql.end();}
