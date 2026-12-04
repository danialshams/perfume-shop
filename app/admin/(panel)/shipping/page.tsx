"use client";
import {useCallback,useEffect,useState,type FormEvent} from "react";
import Link from "next/link";
import {ArrowRight, Plus, Save, Trash2, ExternalLink} from "lucide-react";
import type {FertiniShippingMethod} from "@/lib/fertini-site-content";

export default function ShippingAdmin(){
 const [methods,setMethods]=useState<FertiniShippingMethod[]>([]);
 const [activeMethod,setActiveMethod]=useState<string|null>(null);
 const [mobileEdit,setMobileEdit]=useState(false);
 const [confirmRemoval,setConfirmRemoval]=useState(false);
 const [busy,setBusy]=useState(false);
 const [loaded,setLoaded]=useState(false);
 const [error,setError]=useState("");
 const [success,setSuccess]=useState("");
 const [baseline,setBaseline]=useState("[]");
 const selected=methods.find(method=>method.id===activeMethod) ?? methods[0];

 const load=useCallback(async(signal?:AbortSignal)=>{
  try{
   const response=await fetch("/api/v1/admin/store-settings",{cache:"no-store",signal});
   const data=await response.json();
   if(!response.ok)throw Error(data.error||"دریافت روش‌های ارسال ممکن نشد.");
   if(signal?.aborted)return;
   const items=Array.isArray(data.shipping)?data.shipping as FertiniShippingMethod[]:[];
   setMethods(items);setBaseline(JSON.stringify(items));setLoaded(true);setError("");
  }catch(problem){
   if(!signal?.aborted)setError(problem instanceof Error?problem.message:"دریافت روش‌های ارسال ممکن نشد.");
  }
 },[]);
 useEffect(()=>{
  const controller=new AbortController();
  const frame=window.requestAnimationFrame(()=>{void load(controller.signal);});
  return()=>{window.cancelAnimationFrame(frame);controller.abort();};
 },[load]);

 const dirty=JSON.stringify(methods)!==baseline;
 const edit=(id:string,patch:Partial<FertiniShippingMethod>)=>{
  setSuccess("");
  setMethods(current=>current.map(method=>method.id===id?{...method,...patch}:method));
 };
 function select(id:string){
  setActiveMethod(id);setMobileEdit(true);setConfirmRemoval(false);
 }
 function addMethod(){
  const entry={id:"delivery-"+Date.now(),name:"روش ارسال جدید",description:"",estimatedDays:"",cost:0,enabled:false};
  setMethods(current=>[...current,entry]);setSuccess("");select(entry.id);
 }
 function removeMethod(id:string){
  setMethods(current=>current.filter(method=>method.id!==id));
  setActiveMethod(null);setMobileEdit(false);setConfirmRemoval(false);setSuccess("");
 }

 async function save(e:FormEvent){
  e.preventDefault();
  if(!loaded||!dirty)return;
  setBusy(true);setError("");setSuccess("");
  try{
   const response=await fetch("/api/v1/admin/store-settings",{method:"PUT",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({kind:"shipping",value:methods})});
   const data=await response.json();
   if(!response.ok||!data.saved||!Array.isArray(data.value))throw Error(data.error||"ذخیره انجام نشد.");
   setMethods(data.value);setBaseline(JSON.stringify(data.value));
   setSuccess("روش‌های ارسال ذخیره شدند و در راهنمای ارسال فروشگاه قابل مشاهده‌اند.");
  }catch(problem){setError(problem instanceof Error?problem.message:"ذخیره انجام نشد.");}
  finally{setBusy(false);}
 }
 return <div dir="rtl">
  <header className="fst-page-heading">
   <div><small>FERTINI / DELIVERY</small><h1>روش‌های ارسال</h1><p>روش‌هایی که مشتری در راهنمای ارسال فروشگاه می‌بیند.</p></div>
   <Link className="fst-btn min-h-11" href="/shipping" target="_blank" rel="noreferrer">مشاهدهٔ راهنمای مشتری <ExternalLink size={16}/></Link>
  </header>
  <p className="fst-notice mb-4">مبلغ‌های این بخش فقط در راهنما نمایش داده می‌شوند و در پرداخت نهایی اعمال نمی‌شوند.</p>
  {error&&<div role="alert" className="fst-error mb-4">{error} {!loaded&&<button type="button" className="fst-btn min-h-11" onClick={()=>void load()}>تلاش دوباره</button>}</div>}
  {success&&<p role="status" className="fst-notice mb-4">{success}</p>}
  {!loaded&&!error&&<p role="status" className="fst-empty">در حال دریافت روش‌های ارسال…</p>}
  <form className="fst-shipping-workbench" onSubmit={save}>
   <aside className={`fst-shipping-index ${mobileEdit?"max-[820px]:!hidden":""}`} aria-label="روش‌های ارسال">
    <div className="fst-campaign-index__head"><h2>روش‌های ثبت‌شده</h2><span>{methods.length.toLocaleString("fa-IR")} روش</span></div>
    {methods.map(method=><button type="button" key={method.id}
      className={"fst-shipping-index__item min-h-11 "+(selected?.id===method.id?"is-active":"")}
      aria-pressed={selected?.id===method.id} onClick={()=>select(method.id)}>
      <strong className="break-words">{method.name}</strong>
      <small>{Number(method.cost).toLocaleString("fa-IR")} تومان · {method.estimatedDays||"بدون زمان تحویل"}</small>
      <span>{method.enabled?"قابل نمایش":"پنهان"}</span>
    </button>)}
    {loaded&&!methods.length&&<p className="fst-helper px-3 py-2">هنوز روشی ثبت نشده است.</p>}
    <button type="button" className="fst-btn fst-btn-primary mt-2 min-h-11" disabled={!loaded||busy||methods.length>=12} onClick={addMethod}>
     <Plus size={16} aria-hidden="true"/> روش ارسال جدید
    </button>
   </aside>
   <div className="fst-shipping-editor">
    {selected&&<section className={`fst-card fst-simple-form ${mobileEdit?"":"max-[820px]:!hidden"}`} aria-label="ویرایش روش ارسال">
     <button type="button" className="fst-btn min-h-11 min-[821px]:hidden" onClick={()=>{setMobileEdit(false);setConfirmRemoval(false)}}>
      <ArrowRight size={16} aria-hidden="true"/> بازگشت به روش‌ها
     </button>
     <div className="fst-editor-heading">
      <h2 className="break-words">{selected.name}</h2>
      <button type="button" className="min-h-11 min-w-11" aria-label="حذف روش" onClick={()=>setConfirmRemoval(true)} disabled={busy}><Trash2 size={17}/></button>
     </div>
     {confirmRemoval&&<div role="group" aria-label="تأیید حذف روش" className="rounded-lg border border-rose-100 bg-rose-50 p-3 text-sm text-rose-900">
      این روش از فهرست حذف شود؟ حذف با ذخیرهٔ تغییرات اعمال می‌شود.
      <div className="mt-2 flex gap-2">
       <button className="fst-btn min-h-11" type="button" onClick={()=>setConfirmRemoval(false)}>انصراف</button>
       <button className="fst-btn min-h-11" type="button" onClick={()=>removeMethod(selected.id)}>حذف روش</button>
      </div>
     </div>}
     <div className="fst-marketing-fields">
      <label className="fst-field">نام روش ارسال<input required maxLength={100} value={selected.name} onChange={event=>edit(selected.id,{name:event.target.value})}/></label>
      <label className="fst-field">هزینهٔ نمایشی (تومان)<input required type="number" min="0" max="1000000000" value={selected.cost} onChange={event=>edit(selected.id,{cost:Number(event.target.value)})}/></label>
      <label className="fst-field">زمان تقریبی تحویل<input maxLength={100} value={selected.estimatedDays} onChange={event=>edit(selected.id,{estimatedDays:event.target.value})} placeholder="مثلاً ۲ تا ۵ روز کاری"/></label>
      <label className="fst-visibility min-h-11"><input type="checkbox" checked={selected.enabled} onChange={event=>edit(selected.id,{enabled:event.target.checked})}/> نمایش در راهنمای مشتری</label>
     </div>
     <label className="fst-field">توضیح روش<textarea maxLength={300} value={selected.description} onChange={event=>edit(selected.id,{description:event.target.value})}/></label>
    </section>}
    {loaded&&dirty&&<div className="fst-save-bar"><span>تغییرات ذخیره نشده‌اند.</span>
     <button type="submit" disabled={busy} className="fst-btn fst-btn-primary min-h-11"><Save size={16}/>{busy?"در حال ذخیره…":"ذخیره روش‌ها"}</button>
    </div>}
   </div>
  </form>
 </div>;
}
