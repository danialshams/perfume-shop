import "../products/catalog-admin.css";
import CategoriesManagement from "@/components/category/categories-management";
import { App as AntdApp } from "antd";

export default function AdminCategoriesPage() {
  return (
    <AntdApp>
      <CategoriesManagement />
    </AntdApp>
  );
}
