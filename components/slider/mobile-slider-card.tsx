"use client";
import {Pencil,Trash2} from "lucide-react";
import AdminStatusBadge from "../panel-sections/admin-status-badge";
import type {SliderItem} from "./slider-types";

export default function MobileSliderCard({slider,onEdit,onDelete}:{
 slider:SliderItem;onEdit:()=>void;onDelete:()=>void;
}){
 const active=slider.is_active===true||slider.is_active===1;
 const placement=slider.placement==="PRODUCTS"?"صفحه محصولات":"صفحه اصلی";
 return <article className="fst-card grid gap-3">
  <div className="flex items-start gap-3">
   {slider.image_url?<img src={slider.image_url} alt="" className="size-14 shrink-0 rounded-lg object-cover"/>:
    <span className="grid size-14 shrink-0 place-items-center rounded-lg bg-neutral-100 text-[11px]">بدون عکس</span>}
   <div className="min-w-0 flex-1">
    <h3 className="break-words text-sm font-bold">{slider.product_name||slider.title||"بدون محصول"}</h3>
    <p className="mt-1 text-xs text-neutral-500">{placement} · #{slider.id}</p>
   </div>
   <AdminStatusBadge type={active?"active":"inactive"} label={active?"فعال":"غیرفعال"}/>
  </div>
  <div className="flex flex-wrap gap-2">
   <button type="button" className="fst-btn fst-btn-primary min-h-11 flex-1" onClick={onEdit}><Pencil size={15}/>ویرایش</button>
   <button type="button" className="fst-btn min-h-11" onClick={onDelete} aria-label="حذف اسلایدر"><Trash2 size={15}/>حذف</button>
  </div>
 </article>;
}
