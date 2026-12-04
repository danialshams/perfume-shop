"use client";

import { createProduct, uploadProductImage } from "@/lib/api";
import { getScentFamilies } from "@/lib/product";
import type { ScentFamily } from "@/lib/product";
import { toSlug } from "@/lib/utils";
import { App, Drawer, Form, Radio } from "antd";
import { useEffect, useRef, useState } from "react";
import {ProductFieldsGroup,ProductFormFooter,showProductValidationError} from "./product-form-ui";
import ProductBasicInfoFields from "./ProductBasicInfoFields";
import ProductImagesList from "./ProductImagesList";
import ProductVariantsList from "./ProductVariantsList";
import VoiceUploader from "./VoiceUploader";
import {validateMediaMeta} from "@/lib/admin-media-validation";

type ProductType = "SINGLE" | "GROUPED";

type Props = {
    open: boolean;
    onClose: () => void;
    onSuccess?: () => void;
    categories: any[];
};

export default function CreateProductDrawer({
    open,
    onClose,
    onSuccess,
    categories,
}: Props) {
    const [form] = Form.useForm();
    const {message,modal}=App.useApp();
    const initialSnapshot=useRef<string|null>(null);
    const [mediaUploads,setMediaUploads]=useState(0);
    const markMediaUpload=(busy:boolean)=>setMediaUploads(value=>Math.max(0,value+(busy?1:-1)));

    const [selectedType, setSelectedType] = useState<ProductType>("SINGLE");
    const watchedName=Form.useWatch("name",form);
    const watchedFamilyMode=Form.useWatch("scent_family_mode",form);
    const watchedFamilyId=Form.useWatch("scent_family_id",form);
    const watchedNewFamily=Form.useWatch("new_scent_family",form);
    const watchedImages=Form.useWatch("images",form);
    const watchedVariants=Form.useWatch("variants",form);
    const productReady=String(watchedName??"").trim().length>=2 &&
      (watchedFamilyMode==="NEW"
       ? String(watchedNewFamily?.name??"").trim().length>=2
       : Number(watchedFamilyId)>0) &&
      Array.isArray(watchedImages)&&watchedImages.filter((im:any)=>im?.image_url&&im.is_main).length===1 &&
      Array.isArray(watchedVariants)&&watchedVariants.length>0&&
      (selectedType==="GROUPED"||watchedVariants.length===1) &&
      watchedVariants.every((v:any)=>
       Number.isFinite(Number(v?.price))&&Number(v.price)>0&&
       Number.isInteger(Number(v?.stock_qty))&&Number(v.stock_qty)>=0&&
       (v?.discount_price==null||v.discount_price===""||Number(v.discount_price)<Number(v.price))&&
       (selectedType==="SINGLE"||
         (Array.isArray(v?.images)&&v.images.filter((im:any)=>im?.image_url&&im.is_main).length===1)));


    const [uploadingMap, setUploadingMap] = useState<Record<string, boolean>>(
        {},
    );
    const [submitting, setSubmitting] = useState(false);

    const [scentFamilies, setScentFamilies] = useState<ScentFamily[]>([]);
    const [loadingScentFamilies, setLoadingScentFamilies] = useState(false);

    useEffect(() => {
        if (!open) {
            initialSnapshot.current=null;
            form.resetFields();
            setSelectedType("SINGLE");
            setUploadingMap({});
            setSubmitting(false);
            setMediaUploads(0);
            setScentFamilies([]);
            setLoadingScentFamilies(false);
        }
    }, [open, form]);

    useEffect(() => {
        if (!open) return;

        let ignore = false;

        async function loadScentFamilies() {
            setLoadingScentFamilies(true);

            try {
                const data = await getScentFamilies();

                if (!ignore) {
                    setScentFamilies(Array.isArray(data) ? data : []);
                }
            } catch (error) {
                console.error("Failed to load scent families:", error);

                if (!ignore) {
                    setScentFamilies([]);
                }
            } finally {
                if (!ignore) {
                    setLoadingScentFamilies(false);
                }
            }
        }

        loadScentFamilies();

        return () => {
            ignore = true;
        };
    }, [open]);

    const isUploading = (key: string) => Boolean(uploadingMap[key]);

    const setImageUploading = (key: string, value: boolean) => {
        setUploadingMap((prev) => ({
            ...prev,
            [key]: value,
        }));
    };

    const validateBeforeUpload=(file:File)=>{const x=validateMediaMeta(file,"image");if(!x.ok)throw Error(x.error);return true};
    const validateVoiceBeforeUpload=(file:File)=>{const x=validateMediaMeta(file,"voice");if(!x.ok)throw Error(x.error);return true};

    const normalizeVariants = (variants: any[], type: ProductType) => {
        if (type === "SINGLE") {
            const firstVariant =
                Array.isArray(variants) && variants.length > 0
                    ? variants[0]
                    : {};

            return [
                {
                    volume_ml:
                        firstVariant?.volume_ml === "" ||
                            firstVariant?.volume_ml === undefined ||
                            firstVariant?.volume_ml === null
                            ? null
                            : Number(firstVariant.volume_ml),

                    price: Number(firstVariant?.price ?? 0),

                    discount_price:
                        firstVariant?.discount_price === "" ||
                            firstVariant?.discount_price === undefined ||
                            firstVariant?.discount_price === null
                            ? null
                            : Number(firstVariant.discount_price),

                    stock_qty: Number(firstVariant?.stock_qty ?? 0),

                    is_active:
                        firstVariant?.is_active === undefined
                            ? true
                            : Boolean(firstVariant.is_active),

                    images: [],
                },
            ];
        }

        return Array.isArray(variants)
            ? variants.map((variant: any) => ({
                volume_ml:
                    variant?.volume_ml === "" ||
                        variant?.volume_ml === undefined ||
                        variant?.volume_ml === null
                        ? null
                        : Number(variant.volume_ml),

                price: Number(variant?.price ?? 0),

                discount_price:
                    variant?.discount_price === "" ||
                        variant?.discount_price === undefined ||
                        variant?.discount_price === null
                        ? null
                        : Number(variant.discount_price),

                stock_qty: Number(variant?.stock_qty ?? 0),

                is_active:
                    variant?.is_active === undefined
                        ? true
                        : Boolean(variant.is_active),

                images: Array.isArray(variant?.images)
                    ? variant.images.filter((image: any) => image?.image_url)
                    : [],
            }))
            : [];
    };

    const buildInitialVariants = (type: ProductType) => {
        if (type === "SINGLE") {
            return [
                {
                    volume_ml: 100,
                    price: 0,
                    discount_price: null,
                    stock_qty: 0,
                    is_active: true,
                    images: [],
                },
            ];
        }

        return [
            {
                volume_ml: 100,
                price: 0,
                discount_price: null,
                stock_qty: 0,
                is_active: true,
                images: [
                    {
                        image_url: "",
                        is_main: true,
                    },
                ],
            },
        ];
    };

    const handleSelectType = (type: ProductType) => {
        if(type===selectedType)return;
        setSelectedType(type);
        // Preserve entered name, category, scent family and uploaded media when
        // switching between single-size and multi-size products.
        form.setFieldsValue({type,variants:buildInitialVariants(type)});
    };

    const uploadInProgress=mediaUploads>0||Object.values(uploadingMap).some(Boolean);
    const requestClose=()=>{
        if(submitting||uploadInProgress)return;
        const dirty=initialSnapshot.current===null?form.isFieldsTouched():initialSnapshot.current!==JSON.stringify(form.getFieldsValue(true));
        if(!dirty){onClose();return;}
        modal.confirm({title:"تغییرات ذخیره نشده",content:"با خروج، اطلاعات واردشده برای این محصول ذخیره نمی‌شود.",okText:"خروج بدون ذخیره",cancelText:"ادامه ویرایش",okButtonProps:{danger:true},onOk:onClose});
    };
    const handleSubmit = async () => {
        if(uploadInProgress){message.warning("ابتدا منتظر پایان آپلود فایل‌ها بمانید.");return;}
        const values=await form.validateFields().catch(error=>{
            showProductValidationError(error,path=>form.scrollToField(path,{focus:true}));
            return null;
        });
        if(!values)return;

        setSubmitting(true);

        try {
            const categoryLinks =
                values.parent_category_id && values.category_id
                    ? [
                        {
                            parent_id: Number(values.parent_category_id),
                            child_id: Number(values.category_id),
                        },
                    ]
                    : [];

            const {
                scent_family_mode,
                scent_family_id,
                new_scent_family,
                ...restValues
            } = values;

            const payload = {
                ...restValues,

                type: selectedType,
                is_featured:false,
                status: "ACTIVE",
                slug: toSlug(values.name || ""),

                category_id: values.category_id ?? null,
                parent_category_id: values.parent_category_id ?? null,
                category_links: categoryLinks,

                scent_family_id:
                    scent_family_mode === "EXISTING"
                        ? scent_family_id
                            ? Number(scent_family_id)
                            : null
                        : null,

                new_scent_family:
                    scent_family_mode === "NEW"
                        ? {
                            name: String(
                                new_scent_family?.name ?? "",
                            ).trim(),
                            image_url: String(
                                new_scent_family?.image_url ?? "",
                            ).trim(),
                        }
                        : undefined,

                images: Array.isArray(values.images)
                    ? values.images.filter((item: any) => item?.image_url)
                    : [],

                variants: normalizeVariants(
                    values.variants || [],
                    selectedType,
                ),
            };
          
            await createProduct(payload);
            message.success("محصول با موفقیت در دیتابیس ثبت شد.");

            form.resetFields();
            setSelectedType("SINGLE");

            onSuccess?.();
            onClose();
        } catch(error) {
            message.error(error instanceof Error?error.message:"ثبت محصول انجام نشد. اتصال دیتابیس و فایل‌ها را بررسی کنید.");
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Drawer
            rootClassName="fst-product-drawer fst-catalog-drawer"
            open={open}
            onClose={requestClose}
            afterOpenChange={visible=>{
                if(visible&&initialSnapshot.current===null&&!form.isFieldsTouched())initialSnapshot.current=JSON.stringify(form.getFieldsValue(true));
            }}
            footer={<ProductFormFooter busy={submitting} blocked={uploadInProgress} ready={productReady} saveLabel="ثبت محصول" onSave={handleSubmit} onClose={requestClose}/>}
            title="ایجاد محصول"
            size="min(100vw, 820px)"
            destroyOnHidden
            mask={{closable:!uploadInProgress&&!submitting}}
            placement="left"
        >
            <Form form={form} layout="vertical" className="fst-product-form"
              initialValues={{
                type:"SINGLE",status:"ACTIVE",is_active:true,
                is_featured:false,is_best_seller:false,scent_family_mode:"EXISTING",
                images:[{image_url:"",is_main:true}],
                variants:[{volume_ml:100,price:0,discount_price:null,stock_qty:0,is_active:true,images:[]}],
              }}>
                <div className="fst-product-type-choice">
                  <span>نوع محصول</span>
                  <Radio.Group optionType="button" buttonStyle="solid"
                    value={selectedType} onChange={e=>handleSelectType(e.target.value)}>
                    <Radio.Button value="SINGLE">عطر تکی</Radio.Button>
                    <Radio.Button value="GROUPED">چند حجم / مدل</Radio.Button>
                  </Radio.Group>
                  <small>{selectedType==="SINGLE"?"برای یک حجم یا مدل":"برای عطرهای دارای چند حجم یا قیمت متفاوت"}</small>
                </div>
                    <ProductBasicInfoFields
                        categories={categories}
                        scentFamilies={scentFamilies}
                    />

                    {loadingScentFamilies ? (
                        <div className="mb-4 text-xs text-neutral-500">
                            در حال دریافت گروه‌های بویایی...
                        </div>
                    ) : null}

                    <ProductFieldsGroup title="قیمت و موجودی" hint="حجم، قیمت و تعداد قابل فروش" initialOpen>
                    <ProductVariantsList
                        form={form}
                        productType={selectedType}
                        isUploading={isUploading}
                        setImageUploading={setImageUploading}
                        uploadProductImage={uploadProductImage}
                        validateBeforeUpload={validateBeforeUpload}
                    />
                    </ProductFieldsGroup>

                    <ProductFieldsGroup title="تصاویر محصول" hint="حداقل یک عکس اصلی برای ثبت لازم است" initialOpen>
                        <ProductImagesList form={form} validateBeforeUpload={validateBeforeUpload} onUploadingChange={markMediaUpload}/>
                    </ProductFieldsGroup>
                    <ProductFieldsGroup title="معرفی صوتی" hint="افزودن فایل صوتی اختیاری است">
                        <VoiceUploader form={form} validateBeforeUpload={validateVoiceBeforeUpload} onUploadingChange={markMediaUpload}/>
                    </ProductFieldsGroup>
                    {uploadInProgress&&<p role="status" className="mt-4 text-xs text-amber-800">آپلود فایل در جریان است.</p>}

                    {!productReady&&<p role="status" className="fst-product-hint">برای ثبت، نام، گروه بویایی، قیمت و موجودی را کامل کنید و برای هر محصول یا مدل یک تصویر اصلی تعیین کنید.</p>}
                </Form>
        </Drawer>
    );
}
