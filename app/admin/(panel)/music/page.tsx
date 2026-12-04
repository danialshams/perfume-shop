"use client";
import {useEffect,useRef,useState,type FormEvent} from "react";
import {Music2,Save,UploadCloud} from "lucide-react";
import {uploadAdminFile} from "@/lib/admin-upload-client";

type Music={enabled:boolean;audioUrl:string};
const fallback:Music={enabled:true,audioUrl:"/audio/luxury-piano.mp3"};
export default function MusicAdmin(){
 const [music,setMusic]=useState<Music>(fallback),[baseline,setBaseline]=useState<Music|null>(null);
 const [busy,setBusy]=useState(false),[uploading,setUploading]=useState(false),[error,setError]=useState(""),[success,setSuccess]=useState("");
 const network=useRef(false);
 const changed=!!baseline&&(baseline.enabled!==music.enabled||baseline.audioUrl!==music.audioUrl);

 useEffect(()=>{
  let active=true;
  fetch("/api/v1/admin/store-settings",{cache:"no-store"}).then(async r=>{
   const d=await r.json();if(!r.ok||!d.music)throw Error(d.error||"تنظیمات موسیقی دریافت نشد.");
   if(active){setMusic(d.music);setBaseline(d.music);}
  }).catch(e=>{if(active)setError(e.message)});
  return()=>{active=false};
 },[]);
 async function upload(file:File){
  if(network.current||!baseline)return;
  network.current=true;setUploading(true);setError("");setSuccess("");
  try{const result=await uploadAdminFile(file,"voice");setMusic(s=>({...s,audioUrl:result.url}));setSuccess("فایل آماده است؛ برای اعمال در فروشگاه ذخیره کن.")}
  catch(e){setError(e instanceof Error?e.message:"آپلود ناموفق بود")}
  finally{network.current=false;setUploading(false)}
 }
 async function save(e:FormEvent){
  e.preventDefault();if(network.current||!changed)return;
  network.current=true;setBusy(true);setError("");setSuccess("");
  try{
   const r=await fetch("/api/v1/admin/store-settings",{method:"PUT",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({kind:"music",value:music})});
   const d=await r.json();if(!r.ok||!d.saved||!d.value)throw Error(d.error||"ذخیره ناموفق");
   setMusic(d.value);setBaseline(d.value);setSuccess(d.value.enabled?"موسیقی فروشگاه فعال شد.":"موسیقی فروشگاه غیرفعال شد.");
  }catch(e){setError(e instanceof Error?e.message:"ذخیره انجام نشد")}
  finally{network.current=false;setBusy(false)}
 }
 return <div><header className="fst-page-heading"><div><small>FERTINI / SOUND</small><h1>موسیقی فروشگاه</h1><p>پخش را روشن یا خاموش کن یا فایل دیگری انتخاب کن.</p></div></header>
 {error&&<p role="alert" className="fst-error">{error}</p>}{success&&<p role="status" className="fst-notice">{success}</p>}
 <form className="fst-card fst-simple-form" onSubmit={save}>
  <label className="fst-visibility min-h-11"><input type="checkbox" checked={music.enabled} disabled={busy||!baseline} onChange={e=>{setMusic(s=>({...s,enabled:e.target.checked}));setSuccess("")}}/> پخش موسیقی در فروشگاه</label>
  <div className="fst-editor-heading"><h2><Music2 size={20}/> پیش‌شنیدن فایل فعلی</h2></div>
  <audio className="w-full" controls preload="none" src={music.audioUrl}>مرورگر پخش صدا را پشتیبانی نمی‌کند.</audio>
  <label className="fst-btn cursor-pointer w-fit min-h-11"><UploadCloud size={17}/>{uploading?"در حال آپلود…":"تعویض فایل موسیقی"}
   <input type="file" className="sr-only" accept=".mp3,.wav,.ogg,.m4a,.aac,.flac,.webm" disabled={busy||uploading||!baseline} onChange={e=>{const file=e.target.files?.[0];if(file)void upload(file);e.target.value=""}}/></label>
  <details className="px-2"><summary className="min-h-11 cursor-pointer content-center text-sm">آدرس فایل و راهنمای پخش</summary>
   <label className="fst-field">آدرس فایل فعلی<input dir="ltr" value={music.audioUrl} readOnly/></label>
   <p className="fst-helper">حداکثر حجم فایل ۲۰ مگابایت است. آغاز پخش تابع مجوز مرورگر و انتخاب کاربر است.</p>
  </details>
  <button type="submit" className="fst-btn fst-btn-primary min-h-11" disabled={busy||uploading||!changed}><Save size={16}/>{busy?"در حال ذخیره…":"ذخیره موسیقی"}</button>
 </form></div>;
}
