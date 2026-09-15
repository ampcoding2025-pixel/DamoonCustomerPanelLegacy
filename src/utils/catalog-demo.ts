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
    id: "electrical",
    title: "برق و اتوماسیون",
    children: [
      { id: "inverter", title: "درایو و اینورتر" },
      { id: "plc", title: "PLC و کنترل" },
      { id: "sensor", title: "سنسور صنعتی" },
    ],
  },
  {
    id: "instrument",
    title: "ابزار دقیق",
    children: [
      { id: "pressure", title: "اندازه‌گیری فشار" },
      { id: "temp", title: "اندازه‌گیری دما" },
    ],
  },
  {
    id: "fluid",
    title: "هیدرولیک و پنوماتیک",
    children: [
      { id: "valve", title: "شیرآلات" },
      { id: "cylinder", title: "سیلندر و جک" },
    ],
  },
  {
    id: "power",
    title: "انتقال قدرت",
    children: [
      { id: "bearing", title: "یاتاقان و بلبرینگ" },
      { id: "belt", title: "تسمه و پولی" },
    ],
  },
];

export const CATALOG_DEMO_PRODUCTS: CatalogDemoProduct[] = [
  {
    id: "p-inv-1",
    title: "اینورتر ۳۷ کیلووات",
    code: "INV-37-D",
    unit: "دستگاه",
    priceLabel: "قیمت توافقی",
    categoryId: "inverter",
    parentId: "electrical",
    summary: "درایو فرکانس متغیر برای الکتروموتورهای صنعتی.",
  },
  {
    id: "p-inv-2",
    title: "اینورتر ۷.۵ کیلووات",
    code: "INV-7.5-C",
    unit: "دستگاه",
    priceLabel: "۱۲۸٬۰۰۰٬۰۰۰ تومان",
    categoryId: "inverter",
    parentId: "electrical",
    summary: "مناسب خطوط بسته‌بندی و نوار نقاله.",
  },
  {
    id: "p-plc-1",
    title: "PLC کامپکت ۱۶ ورودی",
    code: "PLC-16I",
    unit: "عدد",
    priceLabel: "قیمت توافقی",
    categoryId: "plc",
    parentId: "electrical",
    summary: "کنترلر قابل برنامه‌ریزی برای ماشین‌آلات کوچک.",
  },
  {
    id: "p-plc-2",
    title: "ماژول خروجی رله",
    code: "PLC-RLY-8",
    unit: "عدد",
    priceLabel: "۱۸٬۵۰۰٬۰۰۰ تومان",
    categoryId: "plc",
    parentId: "electrical",
    summary: "هشت خروجی رله برای توسعه PLC.",
  },
  {
    id: "p-sen-1",
    title: "سنسور القایی M18",
    code: "PRX-M18",
    unit: "عدد",
    priceLabel: "۴٬۲۰۰٬۰۰۰ تومان",
    categoryId: "sensor",
    parentId: "electrical",
    summary: "تشخیص فلز تا فاصله ۸ میلی‌متر.",
  },
  {
    id: "p-pre-1",
    title: "ترانسمیتر فشار ۱۶ بار",
    code: "PT-16B",
    unit: "عدد",
    priceLabel: "قیمت توافقی",
    categoryId: "pressure",
    parentId: "instrument",
    summary: "خروجی ۴ تا ۲۰ میلی‌آمپر برای خطوط فرآیند.",
  },
  {
    id: "p-pre-2",
    title: "گیج فشار روغنی",
    code: "PG-100",
    unit: "عدد",
    priceLabel: "۲٬۹۰۰٬۰۰۰ تومان",
    categoryId: "pressure",
    parentId: "instrument",
    summary: "نمایشگر آنالوگ ۱۰۰ میلی‌متر.",
  },
  {
    id: "p-tmp-1",
    title: "ترموکوپل نوع K",
    code: "TC-K-2M",
    unit: "عدد",
    priceLabel: "۱٬۱۵۰٬۰۰۰ تومان",
    categoryId: "temp",
    parentId: "instrument",
    summary: "سنسور دما با کابل دو متری.",
  },
  {
    id: "p-vlv-1",
    title: "شیر برقی ۵/۲",
    code: "SOL-52",
    unit: "عدد",
    priceLabel: "۶٬۸۰۰٬۰۰۰ تومان",
    categoryId: "valve",
    parentId: "fluid",
    summary: "شیر پنوماتیک برای جک دو طرفه.",
  },
  {
    id: "p-cyl-1",
    title: "سیلندر پنوماتیک ۵۰×۲۰۰",
    code: "CYL-50-200",
    unit: "عدد",
    priceLabel: "قیمت توافقی",
    categoryId: "cylinder",
    parentId: "fluid",
    summary: "جک استاندارد ISO با کورس ۲۰۰ میلی‌متر.",
  },
  {
    id: "p-brg-1",
    title: "بلبرینگ ۶۳۰۸",
    code: "BRG-6308",
    unit: "عدد",
    priceLabel: "۳٬۴۰۰٬۰۰۰ تومان",
    categoryId: "bearing",
    parentId: "power",
    summary: "بلبرینگ شیار عمیق برای الکتروموتور.",
  },
  {
    id: "p-blt-1",
    title: "تسمه V شکل B-75",
    code: "BLT-B75",
    unit: "عدد",
    priceLabel: "۸۹۰٬۰۰۰ تومان",
    categoryId: "belt",
    parentId: "power",
    summary: "تسمه انتقال قدرت برای پولی صنعتی.",
  },
];
