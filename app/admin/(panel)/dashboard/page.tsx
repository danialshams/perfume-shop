"use client";
import Link from "next/link";
import {useEffect,useState} from "react";
import {Package,ShoppingBag,Shapes,Users,ArrowUpLeft,PanelsTopLeft,Search,RefreshCw,ArrowLeft,MessageCircle,Truck,TriangleAlert} from "lucide-react";

type Recent={id:number;order_number:string|null;customer_name:string|null;total_amount:number;created_at:string;status?:string};
type Overview={products:number|null;orders:number|null;categories:number|null;customers:number|null;pendingShipment?:number|null;lowStockVariants?:number|null;partial:boolean;recent:Recent[]};
const metrics=[
 {key:"products",label:"محصولات",icon:Package,href:"/admin/products"},
 {key:"orders",label:"سفارش‌ها",icon:ShoppingBag,href:"/admin/orders"},
 {key:"categories",label:"دسته‌بندی‌ها",icon:Shapes,href:"/admin/categories"},
 {key:"customers",label:"باشگاه مشتریان",icon:Users,href:"/admin/customers"},
] as const;
const tools=[
 {href:"/admin/content",title:"صفحهٔ اصلی",detail:"چیدمان و محتوای فروشگاه",icon:PanelsTopLeft},
 {href:"/admin/seo",title:"سئو",detail:"عنوان‌ها و تنظیمات گوگل",icon:Search},
] as const;
const orderLabels:Record<string,string>={PENDING:"در انتظار",PENDING_PAYMENT:"در انتظار پرداخت",PAID:"پرداخت‌شده",PROCESSING:"در حال آماده‌سازی",SHIPPED:"ارسال‌شده",DELIVERED:"تحویل‌شده",CANCELLED:"لغوشده",FAILED:"ناموفق"};
const number=(n:number)=>n.toLocaleString("fa-IR");

export default function AdminDashboardPage(){
 const [data,setData]=useState<Overview|null>(null);
 const [error,setError]=useState("");
 const [loading,setLoading]=useState(true);
 const [refresh,setRefresh]=useState(0);
 useEffect(()=>{
  const request=new AbortController();
  fetch("/api/v1/admin/overview",{cache:"no-store",credentials:"same-origin",signal:request.signal})
   .then(async response=>{const value=await response.json().catch(()=>null);
     if(!response.ok||!value)throw Error(value?.error||"دریافت آمار ممکن نشد.");
     return value as Overview;
   })
   .then(value=>{if(!request.signal.aborted)setData(value)})
   .catch(e=>{if(!request.signal.aborted){setData(null);setError(e instanceof Error?e.message:"خطای دریافت آمار")}})
   .finally(()=>{if(!request.signal.aborted)setLoading(false)});
  return()=>request.abort();
 },[refresh]);
 return <div className="fst-dashboard">
  <header className="fst-page-heading">
   <div><h1>نمای کلی فروشگاه</h1><p>سفارش‌ها، پیام‌ها و موجودی در یک نگاه.</p></div>
   <button type="button" className="fst-dashboard-refresh" onClick={()=>{setLoading(true);setError("");setRefresh(i=>i+1)}} disabled={loading} aria-label="به‌روزرسانی آمار" title="به‌روزرسانی آمار">
    <RefreshCw size={17} aria-hidden="true"/></button>
  </header>
  {error&&<div className="fst-error" role="alert">{error}</div>}
  {data?.partial&&<p role="status" className="fst-notice">بعضی آمارها موقتاً در دسترس نیستند.</p>}
  <section className="fst-dashboard-subsection" aria-labelledby="fst-work-today">
   <h2 className="fst-dashboard-title" id="fst-work-today">کارهای امروز</h2>
   <div className="fst-dashboard-priority">
    <Link href="/admin/orders" className="fst-dashboard-task"><Truck size={20} aria-hidden="true"/><div><strong>آماده‌سازی سفارش‌ها</strong><small>پرداخت‌شده و در انتظار ارسال</small></div>{data?.pendingShipment!=null?<span className="fst-dashboard-count">{number(data.pendingShipment)}</span>:<ArrowLeft size={16}/>}</Link>
    <Link href="/admin/support" className="fst-dashboard-task"><MessageCircle size={20} aria-hidden="true"/><div><strong>پیام‌های مشتریان</strong><small>مشاهدهٔ گفتگوها و پاسخ</small></div><ArrowLeft size={16}/></Link>
    <Link href="/admin/products" className="fst-dashboard-task"><TriangleAlert size={20} aria-hidden="true"/><div><strong>موجودی کم</strong><small>حجم‌های رسیده به آستانهٔ کمبود</small></div>{data?.lowStockVariants!=null?<span className="fst-dashboard-count">{number(data.lowStockVariants)}</span>:<ArrowLeft size={16}/>}</Link>
   </div>
  </section>
  <section className="fst-dashboard-orders">
   <div className="fst-dashboard-orders-heading"><h2>آخرین سفارش‌ها</h2><Link href="/admin/orders">همهٔ سفارش‌ها <ArrowLeft size={15} aria-hidden="true"/></Link></div>
   {data?.recent?.length?data.recent.slice(0,5).map(order=><Link href={"/admin/orders?openOrder="+order.id} key={order.id} className="fst-list-row">
    <span><b>{order.customer_name||"مشتری"}</b><small className="block">سفارش #{order.order_number||order.id}{order.status&&orderLabels[order.status]?" · "+orderLabels[order.status]:""}</small></span>
    <strong>{number(Number(order.total_amount||0))} تومان</strong>
   </Link>):<p className="fst-empty">{loading?"در حال دریافت سفارش‌ها…":error?"دریافت سفارش‌ها ممکن نشد.":"هنوز سفارشی ثبت نشده است."}</p>}
  </section>
  <section aria-labelledby="fst-totals">
   <h2 className="fst-dashboard-title" id="fst-totals">آمار فروشگاه</h2>
   <div className="fst-dashboard-metrics">
   {metrics.map(item=><Link href={item.href} className="fst-dashboard-metric" key={item.key}>
    <div><small>{item.label}</small><item.icon size={19} aria-hidden="true"/></div>
    <strong>{loading?"…":data?.[item.key]==null?"—":number(Number(data[item.key]))}</strong>
   </Link>)}
   </div>
  </section>
  <section aria-labelledby="fst-tools">
   <h2 className="fst-dashboard-title" id="fst-tools">ابزارهای فروشگاه</h2>
   <div className="fst-dashboard-priority">
    {tools.map(item=><Link key={item.href} href={item.href} className="fst-dashboard-task">
     <item.icon size={20} aria-hidden="true"/><div><strong>{item.title}</strong><small>{item.detail}</small></div><ArrowUpLeft size={16} aria-hidden="true"/>
    </Link>)}
   </div>
  </section>
 </div>;
}
