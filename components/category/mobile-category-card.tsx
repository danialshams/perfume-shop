"use client";

import {Button,Dropdown} from "antd";
import {Ellipsis,FolderTree,Pencil,Trash2} from "lucide-react";
import type {CategoryItem} from "./category-types";
import AdminStatusBadge from "../panel-sections/admin-status-badge";

type Props={category:CategoryItem;onEdit:()=>void;onDelete:()=>void};

export default function MobileCategoryCard({category,onEdit,onDelete}:Props){
 const active=category.is_active===true||category.is_active===1;
 const parents=category.parent_names??[];
 const children=Number(category.children_count??0);
 const mapLabel=parents.length ? (children?"والد و زیرمجموعه":"زیرمجموعه") : (children?"والد اصلی":"مستقل");
 return <article className="fst-catalog-category-card">
  <header>
   <div>
    <h3 className="flex items-center gap-2"><FolderTree size={16} aria-hidden="true"/>{category.name}</h3>
    <p>{parents.length?parents.join(" ← "):"بدون دستهٔ والد"}{children?(" · "+children.toLocaleString("fa-IR")+" زیرمجموعه"):""}</p>
    <AdminStatusBadge type={active?"active":"inactive"} label={active?"فعال":"غیرفعال"}/>
   </div>
   <div className="fst-catalog-card-actions">
    <Button aria-label={`ویرایش ${category.name}`} icon={<Pencil size={16}/>} onClick={onEdit}/>
    <Dropdown trigger={["click"]} menu={{items:[{key:"delete",label:"حذف دسته‌بندی",danger:true,icon:<Trash2 size={16}/>,onClick:onDelete}]}}>
     <Button aria-label={`گزینه‌های ${category.name}`} icon={<Ellipsis size={18}/>} />
    </Dropdown>
   </div>
  </header>
  <details>
   <summary>جزئیات دسته</summary>
   <p>{mapLabel} · {parents.length.toLocaleString("fa-IR")} والد · {children.toLocaleString("fa-IR")} فرزند</p>
   {category.description&&<p>{category.description}</p>}
  </details>
 </article>;
}
