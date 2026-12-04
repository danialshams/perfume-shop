"use client";
import {useCallback,useEffect,useRef,useState,type FormEvent} from "react";
import {ArrowRight,ChevronDown,MessageCircle,Plus,RefreshCw,Search} from "lucide-react";
import "./fertini-admin-engagement.css";

type Tab="threads"|"reviews"|"faq"|"settings";
type Entry={id:string|number;[key:string]:unknown};
type Message={id:string|number;role:string;body:string;createdAt:string};
type Settings={welcome:string;expectedResponse:string;workingHours:string;enabled:boolean};
type ReviewFilter="PENDING"|"APPROVED"|"REJECTED"|"all";
const defaultSettings:Settings={welcome:"به فرتینی خوش آمدید؛ برای انتخاب رایحه همراهتان هستیم.",expectedResponse:"مشاور رایحه در اولین فرصت پاسخ می‌دهد.",workingHours:"",enabled:true};
const tabs:{id:Tab;label:string}[]=[{id:"threads",label:"چت آنلاین"},{id:"reviews",label:"دیدگاه‌ها"},{id:"faq",label:"سؤال‌های متداول"},{id:"settings",label:"تنظیمات پاسخ‌گویی"}];
const reviewFilters:{id:ReviewFilter;label:string}[]=[{id:"PENDING",label:"در انتظار"},{id:"APPROVED",label:"منتشرشده"},{id:"REJECTED",label:"ردشده"},{id:"all",label:"همه"}];
const reviewStatus=(status:unknown):Exclude<ReviewFilter,"all">=>status==="APPROVED"||status==="REJECTED"?status:"PENDING";
const normalize=(value:string)=>value.toLocaleLowerCase("fa").replace(/ي/g,"ی").replace(/ك/g,"ک").replace(/[\u200c\s]+/g," ").trim();
const errorText=(error:unknown,fallback:string)=>error instanceof Error?error.message:fallback;

export function EngagementAdmin({start="threads"}:{start?:Tab}){
 const [tab,setTab]=useState<Tab>(start),[lists,setLists]=useState<Partial<Record<Tab,Entry[]>>>({});
 const [active,setActive]=useState(""),[messages,setMessages]=useState<Message[]>([]),[thread,setThread]=useState<Entry|null>(null);
 const [chatDrafts,setChatDrafts]=useState<Record<string,string>>({}),[drafts,setDrafts]=useState<Record<string,string>>({});
 const [question,setQuestion]=useState(""),[answer,setAnswer]=useState(""),[createFaq,setCreateFaq]=useState(false),[faqQuery,setFaqQuery]=useState("");
 const [reviewFilter,setReviewFilter]=useState<ReviewFilter>("PENDING");
 const [settings,setSettings]=useState(defaultSettings),[loading,setLoading]=useState(true),[threadLoading,setThreadLoading]=useState(false);
 const [saving,setSaving]=useState(false),[threadBusy,setThreadBusy]=useState<Record<string,boolean>>({});
 const [notice,setNotice]=useState(""),[threadNotice,setThreadNotice]=useState("");
 const scope=useRef({tab:start,active:""});
 const listRequest=useRef(0),threadRequest=useRef(0),mutation=useRef(false),pendingThreads=useRef(new Set<string>());
 const inboxTitle=useRef<HTMLHeadingElement>(null),conversationTitle=useRef<HTMLHeadingElement>(null);
 const items=lists[tab]??[],response=chatDrafts[active]??"";

 const read=useCallback(async(view:string,id?:string)=>{
  const params=new URLSearchParams({view});
  if(id)params.set("id",id);
  const res=await fetch("/api/v1/admin/engagement?"+params,{cache:"no-store"});
  const data=await res.json();
  if(!res.ok)throw Error(data.error||"دریافت اطلاعات ممکن نیست.");
  return data;
 },[]);

 const refresh=useCallback(async(current:Tab,quiet=false)=>{
  const request=++listRequest.current;
  const currentRequest=()=>scope.current.tab===current&&listRequest.current===request;
  if(!quiet)setLoading(true);
  try{
   const result=await read(current);
   if(!currentRequest())return;
   if(current==="settings"){
    const value=result.item;
    setSettings(value?{...defaultSettings,...value,enabled:value.enabled!==false&&value.enabled!==0&&value.enabled!=="0"}:defaultSettings);
   }else setLists(existing=>({...existing,[current]:result.items||[]}));
  }catch(error){if(currentRequest()&&!quiet)setNotice(errorText(error,"خطای دریافت اطلاعات"));}
  finally{if(currentRequest())setLoading(false);}
 },[read]);

 const loadThread=useCallback(async(id:string,quiet=false)=>{
  const request=++threadRequest.current;
  const currentRequest=()=>scope.current.tab==="threads"&&scope.current.active===id&&threadRequest.current===request;
  try{
   const result=await read("thread",id);
   if(!currentRequest())return;
   setThread(result.thread||null);setMessages(result.messages||[]);
  }catch(error){if(currentRequest()&&!quiet)setThreadNotice(errorText(error,"دریافت گفتگو ممکن نیست."));}
  finally{if(currentRequest())setThreadLoading(false);}
 },[read]);

 useEffect(()=>{
  const frame=window.requestAnimationFrame(()=>void refresh(tab));
  return()=>window.cancelAnimationFrame(frame);
 },[tab,refresh]);
 useEffect(()=>{
  if(tab!=="threads")return;
  const timer=window.setInterval(()=>void refresh("threads",true),7000);
  return()=>window.clearInterval(timer);
 },[tab,refresh]);
 useEffect(()=>{
  if(tab!=="threads"||!active)return;
  const timer=window.setInterval(()=>void loadThread(active,true),5000);
  const frame=window.requestAnimationFrame(()=>{
   conversationTitle.current?.focus({preventScroll:true});
   void loadThread(active);
  });
  return()=>{window.clearInterval(timer);window.cancelAnimationFrame(frame)};
 },[tab,active,loadThread]);

 function switchTab(next:Tab){
  if(next===scope.current.tab)return;
  scope.current={tab:next,active:""};listRequest.current++;threadRequest.current++;
  setTab(next);setActive("");setThread(null);setMessages([]);setLoading(true);setThreadLoading(false);
  setNotice("");setThreadNotice("");
 }

 function openThread(id:string){
  if(id===scope.current.active)return;
  scope.current={tab:"threads",active:id};threadRequest.current++;
  setActive(id);setThread(null);setMessages([]);setThreadNotice("");setThreadLoading(true);
 }

 function backToInbox(){
  scope.current={tab:"threads",active:""};threadRequest.current++;
  setActive("");setThread(null);setMessages([]);setThreadNotice("");setThreadLoading(false);
  window.requestAnimationFrame(()=>inboxTitle.current?.focus({preventScroll:true}));
 }

 async function post(data:Record<string,unknown>){
  const res=await fetch("/api/v1/admin/engagement",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
  const result=await res.json();
  if(!res.ok||result.success!==true)throw Error(result.error||"ذخیره انجام نشد.");
 }

 async function act(data:Record<string,unknown>){
  if(mutation.current)return false;
  const current=scope.current.tab;
  mutation.current=true;setSaving(true);setNotice("");
  try{
   await post(data);
   if(scope.current.tab===current){setNotice("تغییرات ذخیره شد.");await refresh(current,true);}
   return true;
  }catch(error){if(scope.current.tab===current)setNotice(errorText(error,"ذخیره انجام نشد."));return false;}
  finally{mutation.current=false;setSaving(false);}
 }

 async function actOnThread(id:string,data:Record<string,unknown>){
  if(!id||pendingThreads.current.has(id))return false;
  const stillOpen=()=>scope.current.tab==="threads"&&scope.current.active===id;
  pendingThreads.current.add(id);setThreadBusy(current=>({...current,[id]:true}));setThreadNotice("");
  try{
   await post({...data,id});
   if(stillOpen()){
    if(data.action==="chatStatus")setThread(current=>current?{...current,status:data.status}:current);
    setThreadNotice(data.action==="chatReply"?"پاسخ ارسال شد.":"وضعیت گفتگو تغییر کرد.");
    void loadThread(id,true);
   }
   if(scope.current.tab==="threads")void refresh("threads",true);
   return true;
  }catch(error){if(stillOpen())setThreadNotice(errorText(error,"عملیات انجام نشد."));return false;}
  finally{pendingThreads.current.delete(id);setThreadBusy(current=>({...current,[id]:false}));}
 }

 async function replyChat(e:FormEvent){
  e.preventDefault();
  const id=scope.current.active,body=chatDrafts[id]??"";
  if(!body.trim()||!id)return;
  if(await actOnThread(id,{action:"chatReply",body})){
   setChatDrafts(current=>current[id]===body?{...current,[id]:""}:current);
  }
 }

 async function newFaq(e:FormEvent){
  e.preventDefault();
  if(await act({action:"faqCreate",question,answer})){setQuestion("");setAnswer("");setCreateFaq(false);}
 }

 const selected=thread??items.find(item=>String(item.id)===active);
 const filteredReviews=items.filter(item=>reviewFilter==="all"||reviewStatus(item.status)===reviewFilter);
 const faqNeedle=normalize(faqQuery);
 const filteredFaqs=items.filter(item=>!faqNeedle||normalize(String(item.question||"")+" "+String(item.answer||"")).includes(faqNeedle));

 return <section className="eng-admin fst-engagement" dir="rtl" data-show-conversation={tab==="threads"&&Boolean(active)}>
  <header className="eng-admin-heading"><div><span>FERTINI / CUSTOMER CARE</span>
    <h1>{tab==="threads"?"چت آنلاین":tab==="reviews"?"مدیریت دیدگاه‌ها":tab==="faq"?"سؤال‌های متداول":"تنظیمات پاسخ‌گویی"}</h1>
    <p>{tab==="threads"?"گفتگوها و پاسخ مشتریان":tab==="reviews"?"دیدگاه‌های جدید و پاسخ‌های فروشگاه":tab==="faq"?"پرسش‌ها و پاسخ‌های فروشگاه":"خوشامدگویی و ساعات پاسخ‌گویی"}</p></div>
   <div className="fst-engagement-heading-actions">
    {tab==="faq"&&<button type="button" onClick={()=>setCreateFaq(value=>!value)} aria-expanded={createFaq}><Plus size={17} aria-hidden="true"/>{createFaq?"بستن فرم":"افزودن"}</button>}
    <button className="fst-engagement-secondary" type="button" aria-label="بازخوانی" onClick={()=>{setNotice("");void refresh(tab)}} disabled={loading||saving}><RefreshCw size={17} aria-hidden="true"/></button>
   </div></header>
  <nav className="eng-admin-tabs" aria-label="بخش‌های پشتیبانی">{tabs.map(t=><button type="button" key={t.id} className={tab===t.id?"active":""} aria-current={tab===t.id?"page":undefined} onClick={()=>switchTab(t.id)}>{t.label}</button>)}</nav>
  {notice&&<p role="status" className="eng-admin-notice">{notice}</p>}
  {tab==="threads"&&<div className="eng-chat-desk">
   <div className="eng-chat-list"><h2 ref={inboxTitle} tabIndex={-1}>صندوق گفتگوها</h2>{items.length?items.map(t=><button type="button" key={t.id} className={active===String(t.id)?"selected":""} aria-current={active===String(t.id)?true:undefined} onClick={()=>openThread(String(t.id))}>
    <MessageCircle size={18} aria-hidden="true"/><span><b>{String(t.visitorName||"مهمان")}</b><small>{String(t.subject||"بدون موضوع")}</small></span><em>{t.status==="CLOSED"?"بسته":"باز"}</em>
   </button>):<p>{loading?"در حال دریافت گفتگوها…":"هنوز گفتگویی ثبت نشده است."}</p>}</div>
   <div className="eng-chat-conversation">
    <div className="fst-engagement-thread-head">
     <button className="fst-engagement-back fst-engagement-secondary" type="button" onClick={backToInbox}><ArrowRight size={17} aria-hidden="true"/> صندوق</button>
     <div><h2 ref={conversationTitle} tabIndex={-1}>{active?String(selected?.visitorName||"گفتگو"):"متن گفتگو"}</h2>{active&&typeof selected?.subject==="string"&&<small>{selected.subject}</small>}</div>
     {active&&selected&&<button className="fst-engagement-secondary" type="button" disabled={threadBusy[active]||threadLoading} onClick={()=>void actOnThread(active,{action:"chatStatus",status:selected.status==="CLOSED"?"OPEN":"CLOSED"})}>{selected.status==="CLOSED"?"بازگشایی":"بستن گفتگو"}</button>}
    </div>
    {!active?<p>یک گفتگو را از فهرست انتخاب کنید.</p>:<>
     {threadNotice&&<p role="status" className="eng-admin-notice">{threadNotice}</p>}
     <div className="eng-chat-stream" aria-label="پیام‌های گفتگو" aria-busy={threadLoading}>{threadLoading?<p>در حال دریافت گفتگو…</p>:messages.length?messages.map(m=><div key={m.id} className={m.role==="ADMIN"?"admin":""}><small>{m.role==="ADMIN"?"پشتیبان":"مشتری"}</small><p>{m.body}</p></div>):<p>هنوز پیامی در این گفتگو نیست.</p>}</div>
     <form onSubmit={replyChat}><label className="sr-only" htmlFor="fertini-chat-reply">متن پاسخ</label><textarea id="fertini-chat-reply" required maxLength={1800} rows={2} value={response} onChange={e=>{const value=e.currentTarget.value;setChatDrafts(current=>({...current,[active]:value}));}} placeholder="پاسخ را بنویسید…"/><button disabled={threadBusy[active]||threadLoading||!thread||!response.trim()}>{threadBusy[active]?"در حال انجام…":"ارسال پاسخ"}</button></form>
    </>}
   </div></div>}
  {tab==="reviews"&&<>
   <div className="fst-engagement-filter" role="group" aria-label="فیلتر وضعیت دیدگاه">{reviewFilters.map(f=><button type="button" key={f.id} className="fst-engagement-secondary" aria-pressed={reviewFilter===f.id} onClick={()=>setReviewFilter(f.id)}>{f.label}</button>)}</div>
   <div className="eng-entry-list">{filteredReviews.length?filteredReviews.map(item=>{
    const id=String(item.id),draftId="review:"+id,status=reviewStatus(item.status);
    return <article key={id}><div className="fst-engagement-entry-title"><strong>{String((item.product as {name?:string}|undefined)?.name||"محصول")}</strong><small>{reviewFilters.find(f=>f.id===status)?.label}</small></div>
     <p>{String(item.body||"")}</p>
     <details><summary>پاسخ و مدیریت دیدگاه <ChevronDown size={16} aria-hidden="true"/></summary>
      <label>پاسخ مدیر<textarea rows={3} maxLength={1500} value={drafts[draftId]??String(item.adminReply||"")} onChange={e=>setDrafts(v=>({...v,[draftId]:e.target.value}))}/></label>
      <div className="fst-engagement-actions"><button type="button" onClick={()=>void act({action:"reviewReply",id,answer:drafts[draftId]??String(item.adminReply||"")})} disabled={saving}>ذخیره پاسخ</button>
       <button type="button" className="fst-engagement-secondary" onClick={()=>void act({action:"review",id,status:"APPROVED"})} disabled={saving||status==="APPROVED"}>تأیید و انتشار</button>
       <button type="button" className="fst-engagement-secondary" onClick={()=>void act({action:"review",id,status:"REJECTED"})} disabled={saving||status==="REJECTED"}>رد دیدگاه</button></div>
     </details>
    </article>;
   }):<p>{loading?"در حال دریافت دیدگاه‌ها…":"دیدگاهی با این وضعیت پیدا نشد."}</p>}</div>
  </>}
  {tab==="faq"&&<>
   <label className="fst-engagement-search"><Search size={18} aria-hidden="true"/><input type="search" value={faqQuery} onChange={e=>setFaqQuery(e.target.value)} aria-label="جست‌وجوی سؤال و پاسخ" placeholder="جست‌وجوی سؤال یا پاسخ…"/></label>
   <div className="eng-entry-list">
    {createFaq&&<form className="eng-entry-add" onSubmit={newFaq}><h2>افزودن سؤال متداول</h2><label>سؤال<textarea required minLength={8} maxLength={600} rows={2} value={question} onChange={e=>setQuestion(e.target.value)}/></label><label>پاسخ<textarea required rows={3} maxLength={2000} value={answer} onChange={e=>setAnswer(e.target.value)}/></label><button disabled={saving||!answer.trim()}>ثبت سؤال و پاسخ</button></form>}
    {filteredFaqs.length?filteredFaqs.map(item=>{const id=String(item.id),draftId="faq:"+id;return <article key={id}><details><summary>{String(item.question||"")} <ChevronDown size={16} aria-hidden="true"/></summary>
     <small>{item.answer?"پرسش و پاسخ":"نیازمند پاسخ"}</small>
     <label>پاسخ متنی<textarea rows={3} maxLength={2000} value={drafts[draftId]??String(item.answer||"")} onChange={e=>setDrafts(v=>({...v,[draftId]:e.target.value}))}/></label>
     <button type="button" onClick={()=>void act({action:"faqReply",id,answer:drafts[draftId]??String(item.answer||"")})} disabled={saving||!(drafts[draftId]??String(item.answer||"")).trim()}>ذخیره پاسخ</button>
    </details></article>}):<p>{loading?"در حال دریافت سؤال‌ها…":"سؤالی پیدا نشد."}</p>}</div>
  </>}
  {tab==="settings"&&<form className="eng-settings" onSubmit={e=>{e.preventDefault();void act({action:"settings",...settings})}}>
   <label>پیام خوشامدگویی<input required maxLength={250} value={settings.welcome} onChange={e=>setSettings(s=>({...s,welcome:e.target.value}))}/><small>متن اولین پیام پنجره چت.</small></label>
   <label>زمان پاسخ‌گویی قابل نمایش<input required maxLength={200} value={settings.expectedResponse} onChange={e=>setSettings(s=>({...s,expectedResponse:e.target.value}))}/></label>
   <label>ساعات کاری<input maxLength={250} value={settings.workingHours} onChange={e=>setSettings(s=>({...s,workingHours:e.target.value}))}/></label>
   <label className="eng-switch"><input type="checkbox" checked={settings.enabled} onChange={e=>setSettings(s=>({...s,enabled:e.target.checked}))}/> فعال‌بودن شروع گفتگوی جدید</label>
   <button disabled={saving||loading}>ذخیره تنظیمات چت</button>
  </form>}
 </section>;
}
