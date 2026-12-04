"use client";

import { ProductQueryParams } from "@/lib/product";
import { Button, Input } from "antd";
import { Search, X } from "lucide-react";

type Props = {
    filters: ProductQueryParams;
    onChange: (next: ProductQueryParams) => void;
    onSearch: () => void;
    onReset: () => void;
};

export default function ProductsFilters({
    filters,
    onChange,
    onSearch,
    onReset,
}: Props) {
    return (
        <section className="fst-catalog-search" aria-label="جست‌وجوی محصولات">
            <Input
                size="large"
                prefix={<Search size={16} aria-hidden="true" />}
                placeholder="نام یا شناسه عطر"
                aria-label="نام یا شناسه عطر"
                value={filters.search ?? ""}
                onChange={(e) => onChange({ ...filters, search: e.target.value, page: 1 })}
                onPressEnter={onSearch}
            />
            <Button size="large" type="default" onClick={onSearch}>جست‌وجو</Button>
            <Button size="large" aria-label="پاک کردن جست‌وجو" title="پاک کردن جست‌وجو" icon={<X size={16}/>} onClick={onReset}/>
        </section>
    );
}
