export type CatalogDemoCategory = {
  id: string;
  title: string;
  children: Array<{ id: string; title: string }>;
};

export type CatalogDemoProduct = {
  id: string;
  title: string;
  code: string;
  unit: string;
  priceLabel: string;
  categoryId: string;
  parentId: string;
  summary: string;
};

export const CATALOG_DEMO_CATEGORIES: CatalogDemoCategory[] = [
  {
    id: "cooling",
    title: "سرمایش صنعتی",
    children: [
      { id: "chiller", title: "چیلر" },
      { id: "cooling-tower", title: "برج خنک‌کن" },
    ],
  },
  {
    id: "coldroom",
    title: "سردخانه",
    children: [
      { id: "compressor", title: "کمپرسور" },
      { id: "evaporator", title: "اواپراتور" },
    ],
  },
  {
    id: "pneumatic",
    title: "پنوماتیک",
    children: [
      { id: "solenoid", title: "شیر برقی" },
      { id: "cylinder", title: "سیلندر" },
    ],
  },
  {
    id: "pump",
    title: "پمپ",
    children: [
      { id: "centrifugal", title: "سانتریفیوژ" },
      { id: "diaphragm", title: "دیافراگمی" },
    ],
  },
  {
    id: "motor",
    title: "الکتروموتور",
    children: [
      { id: "three-phase", title: "سه فاز" },
      { id: "geared", title: "گیربکس‌دار" },
    ],
  },
];

export const CATALOG_DEMO_PRODUCTS: CatalogDemoProduct[] = [
  {
    id: "p-ch-1",
    title: "چیلر هواخنک ۱۰۰ تن",
    code: "CH-100-A",
    unit: "دستگاه",
    priceLabel: "قیمت توافقی",
    categoryId: "chiller",
    parentId: "cooling",
    summary: "چیلر صنعتی برای سالن تولید و فرآیند.",
  },
  {
    id: "p-ct-1",
    title: "برج خنک‌کن مدار باز",
    code: "CT-OR-50",
    unit: "دستگاه",
    priceLabel: "قیمت توافقی",
    categoryId: "cooling-tower",
    parentId: "cooling",
    summary: "برج خنک‌کن فایبرگلاس برای مدار آب خنک.",
  },
  {
    id: "p-cp-1",
    title: "کمپرسور سردخانه بیتزر",
    code: "CMP-BIT-4",
    unit: "دستگاه",
    priceLabel: "۱۸۵٬۰۰۰٬۰۰۰ تومان",
    categoryId: "compressor",
    parentId: "coldroom",
    summary: "کمپرسور نیمه‌هرمتیک برای اتاق سرد.",
  },
  {
    id: "p-ev-1",
    title: "اواپراتور سقفی دو فن",
    code: "EVP-2F",
    unit: "عدد",
    priceLabel: "۴۲٬۰۰۰٬۰۰۰ تومان",
    categoryId: "evaporator",
    parentId: "coldroom",
    summary: "اواپراتور برای نگهداری بالای صفر.",
  },
  {
    id: "p-sol-1",
    title: "شیر برقی ۵/۲",
    code: "SOL-52",
    unit: "عدد",
    priceLabel: "۶٬۸۰۰٬۰۰۰ تومان",
    categoryId: "solenoid",
    parentId: "pneumatic",
    summary: "شیر پنوماتیک برای جک دو طرفه.",
  },
  {
    id: "p-cyl-1",
    title: "سیلندر پنوماتیک ۵۰×۲۰۰",
    code: "CYL-50-200",
    unit: "عدد",
    priceLabel: "قیمت توافقی",
    categoryId: "cylinder",
    parentId: "pneumatic",
    summary: "جک استاندارد ISO با کورس ۲۰۰ میلی‌متر.",
  },
  {
    id: "p-pm-1",
    title: "پمپ سانتریفیوژ استیل",
    code: "PMP-SS-3",
    unit: "دستگاه",
    priceLabel: "قیمت توافقی",
    categoryId: "centrifugal",
    parentId: "pump",
    summary: "پمپ انتقال سیال برای خطوط بهداشتی.",
  },
  {
    id: "p-pm-2",
    title: "پمپ دیافراگمی پنوماتیک",
    code: "PMP-DG-1",
    unit: "دستگاه",
    priceLabel: "۲۸٬۵۰۰٬۰۰۰ تومان",
    categoryId: "diaphragm",
    parentId: "pump",
    summary: "پمپ دیافراگمی برای سیالات غلیظ.",
  },
  {
    id: "p-mt-1",
    title: "الکتروموتور ۱۵ کیلووات",
    code: "MOT-15-3P",
    unit: "دستگاه",
    priceLabel: "۳۴٬۰۰۰٬۰۰۰ تومان",
    categoryId: "three-phase",
    parentId: "motor",
    summary: "موتور سه فاز ۱۵۰۰ دور.",
  },
  {
    id: "p-mt-2",
    title: "گیربکس‌موتور حلزونی",
    code: "MOT-GR-90",
    unit: "دستگاه",
    priceLabel: "قیمت توافقی",
    categoryId: "geared",
    parentId: "motor",
    summary: "الکتروموتور گیربکس‌دار برای نوار نقاله.",
  },
];
