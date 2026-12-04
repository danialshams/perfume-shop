"use client";
import Link from "next/link";
import {usePathname} from "next/navigation";
import {useCallback,useEffect,useRef,useState,useSyncExternalStore,type MouseEvent,type ReactNode} from "react";
import {Home,Package,ShoppingBag,MessageCircle,Menu,X} from "lucide-react";
import {lockDocumentScroll} from "@/lib/document-scroll-lock";
import AdminSidebar from "./admin-sidebar";
import AdminHeader from "./admin-header";

const mobileQuery="(max-width: 820px)";
function listenMobile(callback:()=>void){
 const media=window.matchMedia(mobileQuery);
 if(media.addEventListener){media.addEventListener("change",callback);return()=>media.removeEventListener("change",callback)}
 media.addListener(callback);return()=>media.removeListener(callback);
}
const isMobile=()=>window.matchMedia(mobileQuery).matches;
const isServerMobile=()=>false;
const shortcuts=[
 {href:"/admin/dashboard",title:"خانه",icon:Home},
 {href:"/admin/orders",title:"سفارش‌ها",icon:ShoppingBag},
 {href:"/admin/products",title:"محصولات",icon:Package},
 {href:"/admin/support",title:"پیام‌ها",icon:MessageCircle},
] as const;
export default function AdminShell({children,previewGuest=false}:{children:ReactNode;previewGuest?:boolean}){
 const mobile=useSyncExternalStore(listenMobile,isMobile,isServerMobile);
 const [openedOn,setOpenedOn]=useState<string|null>(null);
 const pathname=usePathname();
 const open=mobile&&pathname===openedOn;
 const drawer=useRef<HTMLElement>(null);
 const closeButton=useRef<HTMLButtonElement>(null);
 const mainRegion=useRef<HTMLElement>(null);
 const opener=useRef<HTMLElement|null>(null);
 const openMenu=useCallback((event:MouseEvent<HTMLButtonElement>)=>{
  if(!isMobile())return;
  opener.current=event.currentTarget;
  setOpenedOn(pathname);
 },[pathname]);
 const closeMenu=useCallback((restore=true)=>{
  setOpenedOn(null);
  if(isMobile())window.requestAnimationFrame(()=>(restore?opener.current:mainRegion.current)?.focus({preventScroll:true}));
 },[]);
 useEffect(()=>{
  if(!open)return;
  const release=lockDocumentScroll();
  closeButton.current?.focus({preventScroll:true});
  const handleKey=(event:KeyboardEvent)=>{
   if(event.key==="Escape"){event.preventDefault();closeMenu();return}
   if(event.key!=="Tab"||!drawer.current)return;
   const targets=Array.from(drawer.current.querySelectorAll<HTMLElement>("button:not([disabled]),a[href],summary,[tabindex='0']"))
    .filter(el=>el.tabIndex>=0&&el.getClientRects().length>0);
   const first=targets[0],last=targets[targets.length-1];
   if(!first||!last){event.preventDefault();return}
   const active=document.activeElement;
   if(event.shiftKey&&(active===first||!drawer.current.contains(active))){event.preventDefault();last.focus()}
   if(!event.shiftKey&&(active===last||!drawer.current.contains(active))){event.preventDefault();first.focus()}
  };
  document.addEventListener("keydown",handleKey);
  return()=>{document.removeEventListener("keydown",handleKey);release()};
 },[open,closeMenu]);
 return <div className="fertini-studio fst-studio-clear" dir="rtl">
  <a href="#admin-main" className="fst-skip-link" inert={open}>رفتن به محتوای اصلی</a>
  <aside id="fst-main-sidebar" ref={drawer} className={"fst-sidebar "+(open?"is-open":"")}
   role={mobile?"dialog":undefined} aria-label="منوی مدیریت فرتینی" aria-modal={open||undefined}
   aria-hidden={mobile&&!open?true:undefined} inert={mobile&&!open}>
   <button ref={closeButton} type="button" aria-label="بستن منو" className="fst-sidebar-close" onClick={()=>closeMenu()}><X size={20}/></button>
   <AdminSidebar onNavigate={()=>closeMenu(false)}/>
  </aside>
  {open&&<button type="button" className="fst-overlay" tabIndex={-1} aria-label="بستن منوی مدیریت" onClick={()=>closeMenu()}/>}
  <div className="fst-workspace" inert={open}>
   <AdminHeader onMenuClick={openMenu} menuOpen={open} previewGuest={previewGuest}/>
   <main id="admin-main" ref={mainRegion} className="fst-main" tabIndex={-1}>{children}</main>
  </div>
  <nav className="fst-mobile-bottom" aria-label="دسترسی سریع مدیریت" inert={open}>
   {shortcuts.map(s=>{
    const active=pathname===s.href||pathname.startsWith(s.href+"/");
    return <Link href={s.href} key={s.href} className={active?"active":""} aria-current={active?"page":undefined}>
     <s.icon size={20} strokeWidth={1.65}/><span>{s.title}</span></Link>;
   })}
   <button type="button" onClick={openMenu} aria-label="سایر بخش‌های مدیریت" aria-expanded={open} aria-controls="fst-main-sidebar"><Menu size={20}/><span>بیشتر</span></button>
  </nav>
 </div>;
}
