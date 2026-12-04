import type {Metadata} from "next";
import type {ReactNode} from "react";
import {headers} from "next/headers";
import {redirect} from "next/navigation";
import {requireAuth} from "@/server/middlewares/auth";
import {isFertiniPreviewGuestEnabled,isFertiniPublicDemoAdminEnabled} from "@/server/admin-preview-guest";
import AdminShell from "@/components/admin/admin-shell";
import AdminAntdProvider from "@/components/panel-sections/admin-antd-provider";
import "./fertini-studio.css";
import "./fertini-unified.css";
import "./fertini-studio-v2.css";
import "./fertini-studio-clear.css";
export const dynamic="force-dynamic";
export const metadata:Metadata={robots:{index:false,follow:false}};
export default async function AdminPanelLayout({children}:{children:ReactNode}){
 if(isFertiniPublicDemoAdminEnabled())return <AdminAntdProvider><AdminShell previewGuest>{children}</AdminShell></AdminAntdProvider>;
 let allowed=false;
 try{
  const current=await headers();
  const user=await requireAuth(new Request("http://localhost/admin",{headers:current}));
  allowed=user.role==="ADMIN";
 }catch{}
 const previewGuest=!allowed&&isFertiniPreviewGuestEnabled();
 if(!allowed&&!previewGuest)redirect("/admin/login");
 return <AdminAntdProvider><AdminShell previewGuest={previewGuest}>{children}</AdminShell></AdminAntdProvider>;
}
