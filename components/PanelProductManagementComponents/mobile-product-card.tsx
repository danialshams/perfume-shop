"use client";
import Image from "next/image";
import {Ellipsis,Eye,PencilLine,RotateCcw,Trash2} from "lucide-react";
import {App,Button,Dropdown} from "antd";
import AdminStatusBadge from "../panel-sections/admin-status-badge";
import {formatPrice,getMainImage,getTotalStock,getVariantPriceInfo,type ProductItem} from "@/lib/product";
import {formatNumber,boolify} from "../panel-sections/persian-number";

type Props={product:ProductItem;onView:()=>void;onEdit:()=>void;onDelete:()=>void;onRestore:()=>void};
export default function MobileProductCard({product,onView,onEdit,onDelete,onRestore}:Props){
 const {modal}=App.useApp();
 const image=getMainImage(product);
 const totalStock=getTotalStock(product);
 const {minPrice,maxPrice,hasRange}=getVariantPriceInfo(product);
 const status=product.status==="ACTIVE"&&boolify(product.is_active)?"active":"inactive";
 const label=product.deleted_at?"حذف‌شده":status==="active"?"در فروشگاه":"پنهان";
 return <article className="fst-mobile-product" aria-label={product.name}>
  <div className="fst-mobile-product-main">
   <div className="fst-mobile-product-photo">{image?
    <Image src={image} alt={product.name} fill unoptimized sizes="80px" className="object-cover"/>:
    <span>بدون عکس</span>}</div>
   <div className="fst-mobile-product-info">
    <h3>{product.name}</h3>
    <div className="fst-mobile-product-badges"><AdminStatusBadge type={status} label={label}/>
     {boolify(product.is_featured)&&<AdminStatusBadge type="featured" label="ویژه"/>}</div>
    <strong>{minPrice?(hasRange?formatPrice(minPrice)+" تا "+formatPrice(maxPrice):formatPrice(minPrice)):"قیمت ثبت نشده"}</strong>
    <small>موجودی: {formatNumber(totalStock)}</small>
   </div>
  </div>
  <div className="fst-catalog-card-actions">
   {product.deleted_at ? <Button icon={<RotateCcw size={16}/>} onClick={onRestore}>بازیابی</Button> : <>
    <Button icon={<PencilLine size={16}/>} onClick={onEdit}>ویرایش</Button>
    <Dropdown trigger={["click"]} menu={{items:[
     {key:"view",label:"جزئیات محصول",icon:<Eye size={16}/>,onClick:onView},
     {key:"delete",label:"حذف محصول",icon:<Trash2 size={16}/>,danger:true,onClick:()=>modal.confirm({
      title:"حذف محصول",content:`آیا از حذف «${product.name}» مطمئن هستید؟`,
      okText:"حذف محصول",cancelText:"انصراف",okButtonProps:{danger:true},onOk:onDelete,
     })},
    ]}}><Button aria-label={`اقدامات بیشتر ${product.name}`} icon={<Ellipsis size={18}/>} /></Dropdown>
   </>}
  </div>
 </article>;
}
