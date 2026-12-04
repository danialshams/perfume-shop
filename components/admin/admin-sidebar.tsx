"use client";
import Link from "next/link";
import {usePathname} from "next/navigation";
import {LayoutDashboard,Package,Shapes,ShoppingBag,PanelsTopLeft,Images,ReceiptText,
 ChevronDown,ExternalLink,Users,TicketPercent,MessageSquare,MessageCircle,HelpCircle,
 Search,Flower2,Music2,Truck,CalendarRange} from "lucide-react";

const groups=[
 {title:"فروش",links:[
  {href:"/admin/orders",title:"سفارش‌ها",icon:ShoppingBag},
  {href:"/admin/payments",title:"تراکنش‌ها",icon:ReceiptText},
  {href:"/admin/shipping",title:"روش‌های ارسال",icon:Truck},
  {href:"/admin/coupons",title:"کدهای تخفیف",icon:TicketPercent}]},
 {title:"کاتالوگ",links:[
  {href:"/admin/products",title:"محصولات و موجودی",icon:Package},
  {href:"/admin/categories",title:"دسته‌بندی محصولات",icon:Shapes},
  {href:"/admin/scent-families",title:"گروه‌های بویایی",icon:Flower2}]},
 {title:"محتوای فروشگاه",links:[
  {href:"/admin/content",title:"مدیریت صفحه اصلی",icon:PanelsTopLeft},
  {href:"/admin/campaigns",title:"کمپین‌ها",icon:CalendarRange},
  {href:"/admin/music",title:"موسیقی فروشگاه",icon:Music2},
  {href:"/admin/seo",title:"تنظیمات سئو",icon:Search},
  {href:"/admin/sliders",title:"اسلایدرهای قدیمی",icon:Images}]},
 {title:"مشتریان و ارتباطات",links:[
  {href:"/admin/support",title:"پیام‌های مشتریان",icon:MessageCircle},
  {href:"/admin/customers",title:"باشگاه مشتریان",icon:Users},
  {href:"/admin/reviews",title:"دیدگاه‌ها",icon:MessageSquare},
  {href:"/admin/faq",title:"سؤال‌های متداول",icon:HelpCircle}]}
] as const;
export const adminSections=groups;

export default function AdminSidebar({onNavigate}:{onNavigate?:()=>void}){
 const pathname=usePathname();
 const selected=(href:string)=>pathname===href||pathname.startsWith(href+"/");
 return <div className="fst-sidebar-body">
  <Link href="/admin/dashboard" onClick={onNavigate} className="fst-sidebar-brand" aria-label="داشبورد فرتینی">
   <span className="fst-brand-text"><strong>FERTINI</strong><small>استودیوی مدیریت</small></span>
   <span className="fst-brand-mark" aria-hidden="true">F.</span>
  </Link>
  <nav className="fst-sidebar-nav" aria-label="بخش‌های پنل">
   <Link onClick={onNavigate} href="/admin/dashboard" aria-current={selected("/admin/dashboard")?"page":undefined}
    className={"fst-side-link fst-side-dashboard "+(selected("/admin/dashboard")?"active":"")}>
    <LayoutDashboard size={18} strokeWidth={1.6}/><span>نمای کلی</span>
   </Link>
   {groups.map(group=>{
    const active=group.links.some(link=>selected(link.href));
    return <details key={group.title+":"+active} className="fst-sidebar-group" open={active?true:undefined}>
     <summary><span>{group.title}</span><ChevronDown size={16} aria-hidden="true"/></summary>
     <div className="fst-side-group-links">
     {group.links.map(link=><Link href={link.href} key={link.href} onClick={onNavigate}
       aria-current={selected(link.href)?"page":undefined}
       className={"fst-side-link "+(selected(link.href)?"active":"")}>
       <link.icon size={18} strokeWidth={1.6}/><span>{link.title}</span>
     </Link>)}
     </div>
    </details>;
   })}
  </nav>
  <a className="fst-site-link" href="/" target="_blank" rel="noreferrer">
   <span>مشاهدهٔ فروشگاه</span><ExternalLink size={16} aria-hidden="true"/>
  </a>
 </div>;
}
