import { cacheRemember } from "./cache";

const NEWS_API = "https://www.damoon-co.com/wp-json/wp/v2/posts";
const PER_PAGE = 8;
const FETCH_TIMEOUT_MS = 20000;
const ALLOWED_HOSTS = new Set(["www.damoon-co.com", "damoon-co.com"]);

export type NewsPost = {
  id: number;
  title: string;
  excerpt: string;
  date: string;
  dateLabel: string;
  url: string;
  image: string;
};

export type NewsPage = {
  page: number;
  perPage: number;
  total: number;
  totalPages: number;
  done: boolean;
  posts: NewsPost[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function renderedText(value: unknown): string {
  if (typeof value === "string") {
    return decodeHtml(value);
  }
  if (isRecord(value) && typeof value.rendered === "string") {
    return decodeHtml(value.rendered);
  }
  return "";
}

function decodeHtml(value: string): string {
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCharCode(parseInt(code, 16)))
    .replace(/\s+/g, " ")
    .trim();
}

function safeImageUrl(value: unknown): string {
  const raw = String(value || "").trim();
  if (!raw) {
    return "";
  }

  try {
    const url = new URL(raw, "https://www.damoon-co.com");
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return "";
    }
    if (!ALLOWED_HOSTS.has(url.hostname)) {
      return "";
    }
    url.protocol = "https:";
    return url.toString();
  } catch {
    return "";
  }
}

function embeddedImage(post: Record<string, unknown>): string {
  const embedded = post._embedded;
  if (!isRecord(embedded)) {
    return "";
  }

  const media = embedded["wp:featuredmedia"];
  const first = Array.isArray(media) ? media[0] : media;
  if (!isRecord(first)) {
    return "";
  }

  const details = isRecord(first.media_details) ? first.media_details : {};
  const sizes = isRecord(details.sizes) ? details.sizes : {};
  const medium = isRecord(sizes.medium) ? sizes.medium.source_url : "";
  const thumbnail = isRecord(sizes.thumbnail) ? sizes.thumbnail.source_url : "";
  return safeImageUrl(medium || thumbnail || first.source_url);
}

function mapPost(row: unknown): NewsPost | null {
  if (!isRecord(row)) {
    return null;
  }

  const id = Number(row.id);
  const title = renderedText(row.title);
  const url = String(row.link || "").trim();
  if (!id || !title) {
    return null;
  }

  let postUrl = "";
  try {
    const parsedUrl = new URL(url);
    if ((parsedUrl.protocol === "https:" || parsedUrl.protocol === "http:") && ALLOWED_HOSTS.has(parsedUrl.hostname)) {
      parsedUrl.protocol = "https:";
      postUrl = parsedUrl.toString();
    }
  } catch {
    postUrl = "";
  }
  if (!postUrl) {
    return null;
  }

  const date = String(row.date || "");
  const parsed = date ? new Date(date) : null;
  const dateLabel =
    parsed && !Number.isNaN(parsed.getTime())
      ? parsed.toLocaleDateString("fa-IR", { year: "numeric", month: "short", day: "numeric" })
      : "";

  return {
    id,
    title,
    excerpt: renderedText(row.excerpt).slice(0, 140),
    date,
    dateLabel,
    url: postUrl,
    image: embeddedImage(row),
  };
}

async function loadNewsPage(page: number): Promise<NewsPage> {
  const url = new URL(NEWS_API);
  url.searchParams.set("page", String(page));
  url.searchParams.set("per_page", String(PER_PAGE));
  url.searchParams.set("_embed", "1");
  url.searchParams.set("_fields", "id,date,link,title,excerpt,_embedded,_links");

  let res: Response;
  try {
    res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
  } catch {
    throw new Error("اخبار دامون دریافت نشد.");
  }

  if (res.status === 400) {
    return { page, perPage: PER_PAGE, total: 0, totalPages: Math.max(0, page - 1), done: true, posts: [] };
  }

  if (!res.ok) {
    throw new Error("اخبار دامون دریافت نشد.");
  }

  const payload: unknown = await res.json();
  const rows = Array.isArray(payload) ? payload : [];
  const total = Number(res.headers.get("X-WP-Total")) || rows.length;
  const totalPages = Number(res.headers.get("X-WP-TotalPages")) || (rows.length < PER_PAGE ? page : page + 1);

  return {
    page,
    perPage: PER_PAGE,
    total,
    totalPages,
    done: page >= totalPages || rows.length < PER_PAGE,
    posts: rows.map(mapPost).filter((item): item is NewsPost => Boolean(item)),
  };
}

export async function fetchNewsPage(requestedPage = 1): Promise<NewsPage> {
  const page = Math.max(1, Math.floor(Number(requestedPage) || 1));
  return cacheRemember(`news:page:${page}`, () => loadNewsPage(page));
}
