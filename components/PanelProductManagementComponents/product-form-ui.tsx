"use client";

import { Button } from "antd";
import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

/** Native details keeps fields registered, including those in a closed group. */
export function ProductFieldsGroup({title, hint, children, initialOpen=false}:{
 title:string;hint?:string;children:ReactNode;initialOpen?:boolean;
}){
 return <details className="fst-catalog-field-group" open={initialOpen||undefined}>
  <summary><span><strong>{title}</strong>{hint&&<small>{hint}</small>}</span><ChevronDown size={18}/></summary>
  <div className="fst-catalog-field-body">{children}</div>
 </details>;
}

export function ProductFormFooter({busy,blocked,ready,saveLabel,onSave,onClose}:{
 busy:boolean;blocked:boolean;ready:boolean;saveLabel:string;onSave:()=>void;onClose:()=>void;
}){
 return <div className="fst-catalog-form-footer" dir="rtl">
  <Button type="primary" loading={busy} disabled={blocked||!ready||busy} onClick={onSave}>{saveLabel}</Button>
  <Button disabled={blocked||busy} onClick={onClose}>انصراف</Button>
 </div>;
}

export function showProductValidationError(error:unknown,focusField:(path:(string|number)[])=>void){
 const errors=(error as {errorFields?:{name:(string|number)[]}[]})?.errorFields;
 const path=errors?.[0]?.name;
 if(!path?.length)return false;
 const section=document.querySelector<HTMLElement>(".fst-catalog-drawer .ant-drawer-body");
 const selector=`[id="${CSS.escape(path.join("_"))}"]`;
 let item=section?.querySelector(selector);
 if(!item) item=[...document.querySelectorAll(".fst-catalog-drawer .ant-drawer-body")].at(-1)?.querySelector(selector);
 const group=item?.closest("details");
 if(group) group.open=true;
 window.requestAnimationFrame(()=>focusField(path));
 return true;
}
