import { Router, type NextFunction, type Request, type Response } from "express";
import mongoose from "mongoose";
import asyncHandler from "../middleware/asyncHandler";
import config from "../config";
import { requireAuth, requireDeveloper, requireCustomer, requireExpert, requireStaff, redirectIfAuthenticated } from "../middleware/auth";
import { Member, ROLES, serializeMember } from "../models/member";
import { comparePassword, normalizeMobile, toEnglishDigits } from "../utils/password";
import { panelStats } from "../utils/panel";
import { startDidarSync, getDidarSyncProgress, updateDidarPersonProfile, type DidarSyncKind } from "../utils/didar";
import { recordLiveOrder } from "../utils/live-metrics";
import { DidarUser } from "../models/didar-user";
import { DidarCompany } from "../models/didar-company";
import { DidarCustomer } from "../models/didar-customer";
import { DidarProduct } from "../models/didar-product";
import { DidarDeal } from "../models/didar-deal";
import {
  toDidarView,
  pickDidarRow,
  gridProjection,
  detailFields,
  didarProfile,
  didarOwnerCard,
  missingOwnerCard,
  ownerIdFromRecord,
  didarUserPictureUrl,
  didarUserPicPath,
  fetchDidarUserPicture,
  DIDAR_NO_PICTURE_URL,
  isDidarTrue,
  gridColumns,
  USER_GRID_KEYS,
  COMPANY_GRID_KEYS,
  CUSTOMER_GRID_KEYS,
  PRODUCT_GRID_KEYS,
  DEAL_GRID_KEYS,
} from "../utils/didar-view";
import { hydrateDidarRecord } from "../utils/didar-resolve";
import { getDeveloperSettings, setRegistrationEnabled, setDidarApiKey, setBaleBotToken, setBaleSupportChatId, getBaleSupportChatId, saveSepidarSettings, isRegistrationEnabled } from "../utils/settings";
import { BaleSendError, isBaleConfigured, listBaleMessagesPaged, listBaleUsersPaged, parseBaleMessageQuery, parseBaleUserQuery, sendBaleMessage, syncBaleMessenger, getBaleWebhookStatus, registerBaleWebhook, deleteBaleWebhook, verifyBaleBotToken } from "../utils/bale";
import {
  attachCaptcha,
  consumeCaptcha,
  isAuthLocked,
  registerAuthFailure,
  clearAuthFailures,
} from "../utils/captcha";
import {
  ensureCustomerAccess,
  ensureCustomerAccessByDidarId,
  findCustomersForLogin,
  markCustomerLogin,
  resetCustomerPassword,
  serializeCustomer,
  resolvedCustomerAccount,
  updateCustomerAccount,
  updateCustomerPassword,
  setCustomerPanelAccess,
  verifyCustomerPassword,
} from "../utils/customer-access";
import {
  ensureExpertAccess,
  expertBaleChatId,
  expertHasPanelAccess,
  expertLoginBlockedReason,
  expertMissingPassword,
  findExpertsForLogin,
  findDidarUserByPanelId,
  markExpertLogin,
  normalizeBaleChatId,
  resetExpertPassword,
  serializeExpert,
  setExpertBaleChatId,
  updateExpertPassword,
  verifyExpertPassword,
} from "../utils/expert-access";
import { listExpertDeals, getExpertDeal } from "../utils/expert-deals";
import { loadDealWorkspace, updateDealOrder, issueDealDocument, documentKindFrom } from "../utils/deal-workspace";
import { CUSTOMER_ROLE, EXPERT_ROLE } from "../types/user";
import { getErrorMessage, getErrorStatus, HttpError } from "../utils/http-error";
import {
  AUDIENCE_LABELS,
  createNotification,
  isNotificationAudience,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  unreadNotificationCount,
} from "../utils/notifications";
import { parseGridPage, didarSearchFilter, pagedDidarFind } from "../utils/didar-grid-query";
import { fetchNewsPage } from "../utils/news";
import {
  loadPanelCustomer,
  listCatalog,
  listPurchaseRequests,
  listPurchaseHistoryForCustomer,
  listPurchaseHistoryPageForCustomer,
  createPurchaseRequest,
  getPurchaseRequest,
  getPurchaseRequestByDealId,
  getDealOwnerPicturePath,
  submitCustomerPurchaseReview,
  dealStatusLabel,
  dealStatusClass,
  faNumber,
  DIDAR_PRODUCT_FILTER,
} from "../utils/purchase-request";
import { invoiceKindClass } from "../utils/didar-invoice";
import { PurchaseRequest } from "../models/purchase-request";
import {
  PURCHASE_FILE_LIMIT,
  PURCHASE_FILE_MAX_BYTES,
  purchaseFileUpload,
  readPurchaseFile,
  purchaseAttachmentPublicUrl,
  type PurchaseAttachment,
} from "../utils/purchase-files";
import { resolvePublicBaseUrl } from "../utils/network";
import { devUrlScheme } from "../utils/dev-tls";

function panelBaseUrl(req: Request): string {
  return resolvePublicBaseUrl(req, config.publicUrl, config.port, devUrlScheme(config.devHttps));
}

async function sendPurchaseAttachment(
  res: Response,
  requestId: string,
  file: Pick<PurchaseAttachment, "storedName" | "mime" | "originalName">
): Promise<void> {
  const buffer = await readPurchaseFile(requestId, file.storedName);
  const mime = String(file.mime || "application/octet-stream");
  const filename = encodeURIComponent(String(file.originalName || "file"));
  res.setHeader("Content-Type", mime);
  res.setHeader("Content-Length", String(buffer.length));
  res.setHeader("Cache-Control", "private, max-age=86400");
  res.setHeader("Content-Disposition", `${mime.startsWith("image/") ? "inline" : "attachment"}; filename*=UTF-8''${filename}`);
  res.end(buffer);
}

const router = Router();

function loginIdentifier(raw: unknown): string {
  return toEnglishDigits(String(raw || "")).trim().toLowerCase();
}

function wantsJson(req: Request): boolean {
  return String(req.headers.accept || "").includes("application/json");
}

function acceptPurchaseFiles(req: Request, res: Response, next: NextFunction): void {
  purchaseFileUpload.array("files", PURCHASE_FILE_LIMIT)(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }

    const code = err && typeof err === "object" && "code" in err ? String((err as { code?: unknown }).code) : "";
    const message =
      code === "LIMIT_FILE_SIZE"
        ? "حجم هر فایل حداکثر ۵ مگابایت است."
        : code === "LIMIT_FILE_COUNT" || code === "LIMIT_UNEXPECTED_FILE"
          ? "فقط یک فایل می‌توانید پیوست کنید."
          : getErrorMessage(err, "آپلود فایل انجام نشد.");

    if (wantsJson(req)) {
      res.status(400).json({ ok: false, message });
      return;
    }

    req.session.flash = { type: "error", message };
    res.redirect("/purchase-requests");
  });
}

function finishPurchase(req: Request, res: Response, ok: boolean, message: string, extra: Record<string, unknown> = {}): void {
  if (wantsJson(req)) {
    if (ok) {
      req.session.flash = { type: "ok", message };
    }
    req.session.save(() => {
      res.status(ok ? 200 : 400).json({ ok, message, redirect: ok ? "/purchase-requests" : "", ...extra });
    });
    return;
  }

  req.session.flash = { type: ok ? "ok" : "error", message };
  res.redirect("/purchase-requests");
}

function finishDealAction(req: Request, res: Response, ok: boolean, message: string, redirectTo: string): void {
  if (wantsJson(req)) {
    if (ok) {
      req.session.flash = { type: "ok", message };
    }
    req.session.save(() => {
      res.status(ok ? 200 : 400).json({ ok, message, redirect: ok ? redirectTo : "" });
    });
    return;
  }

  req.session.flash = { type: ok ? "ok" : "error", message };
  res.redirect(redirectTo);
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function parseHttpUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return "";
  }

  try {
    const url = new URL(trimmed);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }
    return url.toString().replace(/\/+$/, "");
  } catch {
    return null;
  }
}

function didarSyncPost(kind: DidarSyncKind, redirectTo: string, failMessage: string) {
  return asyncHandler(async (req: Request, res: Response) => {
    if (wantsJson(req)) {
      res.json({ ok: true, ...startDidarSync(kind) });
      return;
    }

    req.setTimeout(30 * 60 * 1000);
    res.setTimeout(30 * 60 * 1000);

    try {
      const result = startDidarSync(kind);
      if (result.running) {
        while (getDidarSyncProgress(kind).running) {
          await sleepMs(400);
        }
      }
      const done = getDidarSyncProgress(kind);
      if (done.error) {
        throw new Error(done.error);
      }
      req.session.flash = {
        type: "ok",
        message: done.message || `${Number(done.upserted).toLocaleString("fa-IR")} مورد از دیدار سینک شد.`,
      };
    } catch (err) {
      req.session.flash = {
        type: "error",
        message: getErrorMessage(err, failMessage),
      };
    }

    res.redirect(redirectTo);
  });
}

function bodyValue(req: Request, key: string): unknown {
  const body = req.body;
  if (!body || typeof body !== "object") {
    return undefined;
  }

  return (body as Record<string, unknown>)[key];
}

function bodyString(req: Request, key: string): string {
  const value = bodyValue(req, key);
  return value == null ? "" : String(value);
}


function loginPayload(req: Request, extra: Record<string, unknown> = {}) {
  return {
    title: "ورود",
    page: "login",
    loginError: null as string | null,
    loginValues: { email: "" },
    captchaImage: attachCaptcha(req),
    ...extra,
  };
}

function registerPayload(req: Request, extra: Record<string, unknown> = {}) {
  return {
    title: "ثبت‌نام",
    page: "register",
    registerError: null as string | null,
    registerValues: { fullName: "", email: "", mobile: "" },
    captchaImage: attachCaptcha(req),
    ...extra,
  };
}

async function renderPanel(req: Request, res: Response): Promise<void> {
  const sessionUser = req.session.user;

  if (!sessionUser) {
    res.redirect("/login");
    return;
  }

  if (sessionUser.role === CUSTOMER_ROLE) {
    const customer = await DidarCustomer.findById(sessionUser.id).lean();
    if (!customer || !isDidarTrue((customer as Record<string, unknown>).CanAccessToPanel)) {
      req.session.destroy(() => {
        res.redirect("/login");
      });
      return;
    }

    req.session.user = serializeCustomer(customer);
    res.redirect("/purchase-requests");
    return;
  }

  if (sessionUser.role === EXPERT_ROLE) {
    if (!config.expertPanelEnabled) {
      req.session.destroy(() => {
        res.redirect("/login");
      });
      return;
    }

    const expert = await DidarUser.findById(sessionUser.id).lean();
    if (!expert || !(await expertHasPanelAccess(String(expert._id || sessionUser.id)))) {
      req.session.destroy(() => {
        res.redirect("/login");
      });
      return;
    }

    req.session.user = serializeExpert(expert);
    res.redirect("/expert");
    return;
  }

  const member = await Member.findById(sessionUser.id);

  if (!member) {
    req.session.destroy(() => {
      res.redirect("/login");
    });
    return;
  }

  req.session.user = serializeMember(member);

  res.render("panel", {
    title: "پنل",
    page: "panel",
    member: req.session.user,
    stats: await panelStats(Member, member),
  });
}

router.get(
  "/",
  requireAuth,
  asyncHandler(async (req, res) => {
    await renderPanel(req, res);
  })
);

router.get("/dashboard", requireAuth, (_req, res) => {
  res.redirect("/");
});

router.get("/login", redirectIfAuthenticated, (req, res) => {
  res.render("login", loginPayload(req));
});

router.get(
  "/register",
  redirectIfAuthenticated,
  asyncHandler(async (req, res) => {
    if (!(await isRegistrationEnabled())) {
      req.session.flash = { type: "error", message: "ثبت‌نام فعلاً غیرفعال است." };
      res.redirect("/login");
      return;
    }

    res.render("register", registerPayload(req));
  })
);

router.get("/captcha", (req, res, next) => {
  const image = attachCaptcha(req);
  req.session.save((err) => {
    if (err) {
      next(err);
      return;
    }

    res.json({ image });
  });
});

router.post(
  "/login",
  redirectIfAuthenticated,
  asyncHandler(async (req, res) => {
    const loginId = loginIdentifier(bodyValue(req, "email") || bodyValue(req, "username"));
    const password = bodyString(req, "password");
    const captcha = bodyString(req, "captcha");
    const loginValues = { email: loginId };

    if (isAuthLocked(req)) {
      res.status(429).render(
        "login",
        loginPayload(req, {
          loginError: "تعداد تلاش بیش از حد بود. چند دقیقه دیگر دوباره امتحان کنید.",
          loginValues,
        })
      );
      return;
    }

    const captchaOk = consumeCaptcha(req, captcha);

    if (!captchaOk) {
      registerAuthFailure(req);
      res.status(400).render(
        "login",
        loginPayload(req, {
          loginError: "کپچا نادرست یا منقضی است.",
          loginValues,
        })
      );
      return;
    }

    if (!loginId || !password) {
      registerAuthFailure(req);
      res.status(400).render(
        "login",
        loginPayload(req, {
          loginError: "ایمیل یا موبایل و رمز عبور را وارد کنید.",
          loginValues,
        })
      );
      return;
    }

    const member = await Member.findOne({ $or: [{ email: loginId }, { username: loginId }] }).select("+password");

    if (member) {
      if (!member.isActive) {
        registerAuthFailure(req);
        res.status(401).render(
          "login",
          loginPayload(req, {
            loginError: "ایمیل یا رمز عبور نادرست است.",
            loginValues,
          })
        );
        return;
      }

      const matches = await comparePassword(password, member.password);

      if (!matches) {
        registerAuthFailure(req);
        res.status(401).render(
          "login",
          loginPayload(req, {
            loginError: "ایمیل یا رمز عبور نادرست است.",
            loginValues,
          })
        );
        return;
      }

      clearAuthFailures(req);
      member.lastLogin = new Date();
      await member.save();

      req.session.user = serializeMember(member);
      res.redirect("/");
      return;
    }

    const experts = await findExpertsForLogin(loginId);
    let expert: Record<string, unknown> | null = null;
    for (const candidate of experts) {
      if (!(await verifyExpertPassword(candidate, password))) {
        continue;
      }
      if (expert) {
        expert = null;
        break;
      }
      expert = candidate;
    }

    if (expert) {
      if (!config.expertPanelEnabled) {
        registerAuthFailure(req);
        res.status(403).render(
          "login",
          loginPayload(req, {
            loginError: "پنل کارشناس فعلاً غیرفعال است.",
            loginValues,
          })
        );
        return;
      }

      const blocked = expertLoginBlockedReason(expert);
      if (blocked) {
        registerAuthFailure(req);
        res.status(403).render(
          "login",
          loginPayload(req, {
            loginError: blocked,
            loginValues,
          })
        );
        return;
      }

      await ensureExpertAccess(expert);
      clearAuthFailures(req);
      await markExpertLogin(String(expert._id || ""));
      req.session.user = serializeExpert(expert);
      res.redirect("/expert");
      return;
    }

    const customers = await findCustomersForLogin(loginId);
    let customer: Record<string, unknown> | null = null;

    for (const candidate of customers) {
      if (!(await verifyCustomerPassword(candidate, password))) {
        continue;
      }
      if (customer) {
        customer = null;
        break;
      }
      customer = candidate;
    }

    if (customer) {
      if (!isDidarTrue(customer.CanAccessToPanel)) {
        registerAuthFailure(req);
        res.status(403).render(
          "login",
          loginPayload(req, {
            loginError: "دسترسی شما به پنل هنوز فعال نشده است.",
            loginValues,
          })
        );
        return;
      }

      clearAuthFailures(req);
      await markCustomerLogin(String(customer.Id || ""));
      req.session.user = serializeCustomer(customer);
      res.redirect("/purchase-requests");
      return;
    }

    registerAuthFailure(req);
    const needsExpertPassword =
      config.expertPanelEnabled &&
      experts.some(
        (candidate) => !expertLoginBlockedReason(candidate) && expertMissingPassword(candidate)
      );
    res.status(401).render(
      "login",
      loginPayload(req, {
        loginError: needsExpertPassword
          ? "رمز پنل کارشناس هنوز ساخته نشده است. از مدیر بخواهید کاربران را سینک کند یا پرونده را در بخش کاربران باز کند."
          : "ایمیل یا رمز عبور نادرست است.",
        loginValues,
      })
    );
  })
);

router.post(
  "/register",
  redirectIfAuthenticated,
  asyncHandler(async (req, res) => {
    if (!(await isRegistrationEnabled())) {
      req.session.flash = { type: "error", message: "ثبت‌نام فعلاً غیرفعال است." };
      res.redirect("/login");
      return;
    }

    const fullName = bodyString(req, "fullName").trim();
    const email = bodyString(req, "email").trim().toLowerCase();
    const mobile = normalizeMobile(bodyValue(req, "mobile"));
    const password = bodyString(req, "password");
    const captcha = bodyString(req, "captcha");
    const registerValues = { fullName, email, mobile };

    if (!consumeCaptcha(req, captcha)) {
      res.status(400).render(
        "register",
        registerPayload(req, {
          registerError: "کپچا نادرست یا منقضی است.",
          registerValues,
        })
      );
      return;
    }

    if (!fullName || !email || !mobile || !password) {
      res.status(400).render(
        "register",
        registerPayload(req, {
          registerError: "همه فیلدهای ثبت‌نام را کامل کنید.",
          registerValues,
        })
      );
      return;
    }

    if (!email.includes("@")) {
      res.status(400).render(
        "register",
        registerPayload(req, {
          registerError: "ایمیل معتبر وارد کنید.",
          registerValues,
        })
      );
      return;
    }

    if (!/^09\d{9}$/.test(mobile)) {
      res.status(400).render(
        "register",
        registerPayload(req, {
          registerError: "شماره موبایل باید با ۰۹ شروع شود و ۱۱ رقم باشد.",
          registerValues,
        })
      );
      return;
    }

    if (password.length < 8) {
      res.status(400).render(
        "register",
        registerPayload(req, {
          registerError: "رمز عبور باید حداقل ۸ کاراکتر باشد.",
          registerValues,
        })
      );
      return;
    }

    const exists = await Member.findOne({ $or: [{ mobile }, { email }] });
    const customerExists = await DidarCustomer.exists({
      $or: [{ username: email }, { Email: new RegExp(`^${email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") }],
    });

    if (exists || customerExists) {
      res.status(409).render(
        "register",
        registerPayload(req, {
          registerError: "این ایمیل یا موبایل قبلاً ثبت شده است.",
          registerValues,
        })
      );
      return;
    }

    const member = await Member.create({
      fullName,
      username: email,
      email,
      mobile,
      password,
      role: ROLES.MEMBER,
    });

    req.session.user = serializeMember(member);
    res.redirect("/");
  })
);

router.get("/logout", (req, res) => {
  req.session.destroy(() => {
    res.clearCookie("damoon.customer.sid");
    res.redirect("/login");
  });
});

router.get(
  "/notifications",
  requireAuth,
  asyncHandler(async (req, res) => {
    const sessionUser = req.session.user;
    if (!sessionUser) {
      res.redirect("/login");
      return;
    }

    const items = await listNotifications(sessionUser);
    res.render("notifications", {
      title: "اعلان‌ها",
      page: "notifications",
      notifications: items,
      audienceLabels: AUDIENCE_LABELS,
    });
  })
);

router.post(
  "/notifications",
  requireDeveloper,
  asyncHandler(async (req, res) => {
    const sessionUser = req.session.user;
    if (!sessionUser) {
      res.redirect("/login");
      return;
    }

    const audienceRaw = bodyString(req, "audience");
    const audience = isNotificationAudience(audienceRaw) ? audienceRaw : "all";

    try {
      await createNotification({
        title: bodyString(req, "title"),
        body: bodyString(req, "body"),
        audience,
        kind: "announcement",
        createdById: sessionUser.id,
        createdByName: sessionUser.fullName,
      });
      req.session.flash = { type: "ok", message: "اعلان برای کاربران انتخاب‌شده ارسال شد." };
    } catch (err) {
      req.session.flash = {
        type: "error",
        message: getErrorMessage(err, "ارسال اعلان انجام نشد."),
      };
    }

    res.redirect("/notifications");
  })
);

router.post(
  "/notifications/read-all",
  requireAuth,
  asyncHandler(async (req, res) => {
    const sessionUser = req.session.user;
    if (!sessionUser) {
      res.status(401).json({ ok: false });
      return;
    }

    await markAllNotificationsRead(sessionUser);
    if (String(req.headers.accept || "").includes("application/json")) {
      res.json({ ok: true, unreadCount: 0 });
      return;
    }

    res.redirect("/notifications");
  })
);

router.post(
  "/notifications/:id/read",
  requireAuth,
  asyncHandler(async (req, res) => {
    const sessionUser = req.session.user;
    if (!sessionUser) {
      res.status(401).json({ ok: false });
      return;
    }

    const item = await markNotificationRead(sessionUser, String(req.params.id || ""));
    const unreadCount = await unreadNotificationCount(sessionUser);
    res.json({ ok: true, notification: item, unreadCount });
  })
);

function clipText(value: string, max: number): string {
  return value.trim().slice(0, max);
}

router.get(
  "/news",
  requireAuth,
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
    try {
      const payload = await fetchNewsPage(page);
      res.json({ ok: true, ...payload });
    } catch (err) {
      res.status(502).json({
        ok: false,
        message: getErrorMessage(err, "اخبار دامون دریافت نشد."),
      });
    }
  })
);

router.get(
  "/expert",
  requireExpert,
  asyncHandler(async (req, res) => {
    const sessionUser = req.session.user;
    if (!sessionUser) {
      res.redirect("/login");
      return;
    }

    const expert = await DidarUser.findById(sessionUser.id).lean();
    if (!expert || !(await expertHasPanelAccess(String(expert._id || sessionUser.id)))) {
      req.session.destroy(() => {
        res.redirect("/login");
      });
      return;
    }

    req.session.user = serializeExpert(expert);
    const page = Math.max(1, parseInt(String(req.query.page || "1"), 10) || 1);
    const result = await listExpertDeals(expert, { page });

    res.render("expert", {
      title: "معاملات من",
      page: "expert",
      deals: result.rows,
      pagination: {
        page: result.page,
        perPage: result.perPage,
        total: result.total,
        totalPages: result.totalPages,
      },
      dealStatusLabel,
      dealStatusClass,
      faNumber,
      stats: result.stats,
    });
  })
);

router.get(
  "/expert/deals/:id",
  requireExpert,
  asyncHandler(async (req, res) => {
    const sessionUser = req.session.user;
    if (!sessionUser) {
      res.redirect("/login");
      return;
    }

    const expert = await DidarUser.findById(sessionUser.id).lean();
    if (!expert || !(await expertHasPanelAccess(String(expert._id || sessionUser.id)))) {
      req.session.destroy(() => {
        res.redirect("/login");
      });
      return;
    }

    req.session.user = serializeExpert(expert);
    const deal = await getExpertDeal(String(req.params.id || ""), expert);
    if (!deal) {
      throw new HttpError("معامله پیدا نشد.", 404);
    }

    res.render("expert-deal", {
      title: (deal.didar && deal.didar.title) || "جزئیات معامله",
      page: "expert",
      deal,
      invoiceKindClass,
      faNumber,
      canManageDeal: true,
      dealWorkspace: {
        roleLabel: "پنل کارشناس",
        backHref: "/expert",
        backLabel: "بازگشت به معاملات",
        catalogUrl: "/staff/catalog",
        itemsAction: `/expert/deals/${deal.id}/items`,
        invoiceAction: `/expert/deals/${deal.id}/invoices`,
      },
    });
  })
);

router.get(
  "/staff/catalog",
  requireStaff,
  asyncHandler(async (req, res) => {
    const q = toEnglishDigits(String(req.query.q || "")).trim();
    const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
    const catalog = await listCatalog(q, page);
    res.json({ ok: true, ...catalog });
  })
);

router.post(
  "/expert/deals/:id/items",
  requireExpert,
  asyncHandler(async (req, res) => {
    const sessionUser = req.session.user;
    const redirectTo = `/expert/deals/${encodeURIComponent(String(req.params.id || ""))}`;
    if (!sessionUser) {
      finishDealAction(req, res, false, "وارد حساب شوید.", "/login");
      return;
    }
    const expert = await DidarUser.findById(sessionUser.id).lean();
    if (!expert || !(await expertHasPanelAccess(String(expert._id || sessionUser.id)))) {
      finishDealAction(req, res, false, "دسترسی کارشناس معتبر نیست.", "/login");
      return;
    }
    const deal = await getExpertDeal(String(req.params.id || ""), expert);
    if (!deal) {
      finishDealAction(req, res, false, "معامله پیدا نشد.", "/expert");
      return;
    }
    try {
      await updateDealOrder(deal.id, bodyValue(req, "items"));
      finishDealAction(req, res, true, "اقلام سفارش در دیدار به‌روز شد.", redirectTo);
    } catch (err) {
      finishDealAction(req, res, false, getErrorMessage(err, "ویرایش سفارش انجام نشد."), redirectTo);
    }
  })
);

router.post(
  "/expert/deals/:id/invoices",
  requireExpert,
  asyncHandler(async (req, res) => {
    const sessionUser = req.session.user;
    const redirectTo = `/expert/deals/${encodeURIComponent(String(req.params.id || ""))}`;
    if (!sessionUser) {
      finishDealAction(req, res, false, "وارد حساب شوید.", "/login");
      return;
    }
    const expert = await DidarUser.findById(sessionUser.id).lean();
    if (!expert || !(await expertHasPanelAccess(String(expert._id || sessionUser.id)))) {
      finishDealAction(req, res, false, "دسترسی کارشناس معتبر نیست.", "/login");
      return;
    }
    const deal = await getExpertDeal(String(req.params.id || ""), expert);
    if (!deal) {
      finishDealAction(req, res, false, "معامله پیدا نشد.", "/expert");
      return;
    }
    try {
      const kind = documentKindFrom(bodyValue(req, "kind"));
      await issueDealDocument(deal.id, kind, expert, {
        expireDays: Number(bodyValue(req, "expireDays")),
        note: bodyString(req, "note"),
        items: bodyValue(req, "items"),
      });
      finishDealAction(req, res, true, kind === "invoice" ? "فاکتور در دیدار صادر شد." : "پیش‌فاکتور در دیدار صادر شد.", redirectTo);
    } catch (err) {
      finishDealAction(req, res, false, getErrorMessage(err, "صدور سند انجام نشد."), redirectTo);
    }
  })
);

router.get(
  "/purchase-requests",
  requireCustomer,
  asyncHandler(async (req, res) => {
    const sessionUser = req.session.user;
    if (!sessionUser) {
      res.redirect("/login");
      return;
    }

    const customer = await loadPanelCustomer(sessionUser.id);
    if (!customer) {
      req.session.destroy(() => {
        res.redirect("/login");
      });
      return;
    }

    req.session.user = serializeCustomer(customer);
    const [catalog, history] = await Promise.all([
      listCatalog("", 1),
      listPurchaseHistoryPageForCustomer(sessionUser.id, String(customer.Id || ""), 1),
    ]);

    res.render("purchase-requests", {
      title: "درخواست خرید",
      page: "purchase-requests",
      products: catalog.products,
      catalogTotal: catalog.total,
      catalogDone: catalog.done,
      customerId: sessionUser.id,
      requests: history.requests,
      historyTotal: history.total,
      historyPage: history.page,
      historyPageCount: history.pageCount,
      captchaImage: attachCaptcha(req),
      dealStatusLabel,
      dealStatusClass,
      faNumber,
    });
  })
);

router.get(
  "/purchase-requests/history",
  requireCustomer,
  asyncHandler(async (req, res) => {
    const sessionUser = req.session.user;
    if (!sessionUser) {
      res.status(401).json({ ok: false, message: "وارد حساب شوید." });
      return;
    }

    const customer = await loadPanelCustomer(sessionUser.id);
    if (!customer) {
      res.status(401).json({ ok: false, message: "وارد حساب شوید." });
      return;
    }

    const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
    const history = await listPurchaseHistoryPageForCustomer(sessionUser.id, String(customer.Id || ""), page);
    res.json({ ok: true, ...history, syncedAt: new Date().toISOString() });
  })
);

router.get(
  "/purchase-requests/catalog",
  requireCustomer,
  asyncHandler(async (req, res) => {
    const q = toEnglishDigits(String(req.query.q || "")).trim();
    const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
    const catalog = await listCatalog(q, page);
    res.json({ ok: true, ...catalog });
  })
);

router.post(
  "/purchase-requests",
  requireCustomer,
  acceptPurchaseFiles,
  asyncHandler(async (req: Request, res: Response) => {
    const sessionUser = req.session.user;
    if (!sessionUser) {
      if (wantsJson(req)) {
        res.status(401).json({ ok: false, message: "وارد حساب شوید." });
        return;
      }
      res.redirect("/login");
      return;
    }

    const customer = await loadPanelCustomer(sessionUser.id);
    if (!customer) {
      req.session.destroy(() => {
        if (wantsJson(req)) {
          res.status(401).json({ ok: false, message: "وارد حساب شوید." });
          return;
        }
        res.redirect("/login");
      });
      return;
    }

    try {
      const captcha = bodyString(req, "captcha");
      if (!consumeCaptcha(req, captcha)) {
        const captchaImage = attachCaptcha(req);
        if (wantsJson(req)) {
          req.session.save(() => {
            res.status(400).json({ ok: false, message: "کپچا درست نیست.", captchaImage });
          });
          return;
        }
        req.session.flash = { type: "error", message: "کپچا درست نیست." };
        res.redirect("/purchase-requests");
        return;
      }

      const uploaded = Array.isArray(req.files) ? req.files : [];
      const request = await createPurchaseRequest(
        customer,
        bodyValue(req, "items"),
        bodyString(req, "note"),
        uploaded,
        panelBaseUrl(req)
      );
      recordLiveOrder();
      const productCount = Array.isArray(request.items) ? request.items.length : 0;
      const fileCount = uploaded.length;
      await createNotification({
        title: "درخواست خرید جدید",
        body: `${sessionUser.fullName} یک درخواست خرید ثبت کرد${productCount ? ` (${productCount} محصول)` : ""}${fileCount ? ` و ${fileCount} پیوست` : ""}.`,
        audience: "developers",
        kind: "purchase",
        createdById: sessionUser.id,
        createdByName: sessionUser.fullName,
      }).catch(() => undefined);
      const history = await listPurchaseHistoryPageForCustomer(sessionUser.id, String(customer.Id || ""), 1);
      finishPurchase(req, res, true, "درخواست خرید ثبت شد و برای تیم فروش ارسال گردید.", history);
    } catch (err) {
      const captchaImage = attachCaptcha(req);
      const message = getErrorMessage(err, "ثبت درخواست خرید انجام نشد.");
      if (wantsJson(req)) {
        req.session.save(() => {
          res.status(400).json({ ok: false, message, captchaImage });
        });
        return;
      }
      req.session.flash = { type: "error", message };
      res.redirect("/purchase-requests");
    }
  })
);

router.post(
  "/purchase-requests/deals/:dealId/review",
  requireCustomer,
  asyncHandler(async (req, res) => {
    const sessionUser = req.session.user;
    if (!sessionUser) {
      res.status(401).json({ ok: false, message: "لطفاً وارد شوید." });
      return;
    }

    const customer = await loadPanelCustomer(sessionUser.id);
    if (!customer) {
      res.status(401).json({ ok: false, message: "حساب کاربری یافت نشد." });
      return;
    }

    const rating = Number(toEnglishDigits(String(req.body?.rating ?? "")));
    const review = String(req.body?.review ?? "");
    try {
      const result = await submitCustomerPurchaseReview(
        sessionUser.id,
        String(customer.Id || ""),
        String(sessionUser.fullName || customer.DisplayName || ""),
        { dealId: String(req.params.dealId || "") },
        rating,
        review
      );
      res.json({ ok: true, message: "امتیاز شما ثبت شد و در دیدار برای تیم فروش نمایش داده می‌شود.", ...result });
    } catch (err) {
      res.status(getErrorStatus(err)).json({ ok: false, message: getErrorMessage(err) });
    }
  })
);

router.post(
  "/purchase-requests/:id/review",
  requireCustomer,
  asyncHandler(async (req, res) => {
    const sessionUser = req.session.user;
    if (!sessionUser) {
      res.status(401).json({ ok: false, message: "لطفاً وارد شوید." });
      return;
    }

    const id = String(req.params.id || "");
    if (!mongoose.isValidObjectId(id)) {
      res.status(400).json({ ok: false, message: "درخواست نامعتبر است." });
      return;
    }

    const customer = await loadPanelCustomer(sessionUser.id);
    if (!customer) {
      res.status(401).json({ ok: false, message: "حساب کاربری یافت نشد." });
      return;
    }

    const rating = Number(toEnglishDigits(String(req.body?.rating ?? "")));
    const review = String(req.body?.review ?? "");
    try {
      const result = await submitCustomerPurchaseReview(
        sessionUser.id,
        String(customer.Id || ""),
        String(sessionUser.fullName || customer.DisplayName || ""),
        { requestId: id },
        rating,
        review
      );
      res.json({ ok: true, message: "امتیاز شما ثبت شد و در دیدار برای تیم فروش نمایش داده می‌شود.", ...result });
    } catch (err) {
      res.status(getErrorStatus(err)).json({ ok: false, message: getErrorMessage(err) });
    }
  })
);

router.get(
  "/purchase-requests/deals/:dealId",
  requireCustomer,
  asyncHandler(async (req, res) => {
    const sessionUser = req.session.user;
    if (!sessionUser) {
      res.redirect("/login");
      return;
    }

    const customer = await loadPanelCustomer(sessionUser.id);
    if (!customer) {
      req.session.destroy(() => {
        res.redirect("/login");
      });
      return;
    }

    req.session.user = serializeCustomer(customer);
    const request = await getPurchaseRequestByDealId(
      String(req.params.dealId || ""),
      sessionUser.id,
      String(customer.Id || "")
    );
    if (!request) {
      throw new HttpError("معامله پیدا نشد.", 404);
    }

    res.render("purchase-request-detail", {
      title: String(request.title || "جزئیات معامله"),
      page: "purchase-requests",
      request,
      dealStatusLabel,
      dealStatusClass,
      invoiceKindClass,
      faNumber,
    });
  })
);

router.get(
  "/purchase-requests/:id",
  requireCustomer,
  asyncHandler(async (req, res) => {
    const sessionUser = req.session.user;
    if (!sessionUser) {
      res.redirect("/login");
      return;
    }

    const customer = await loadPanelCustomer(sessionUser.id);
    if (!customer) {
      req.session.destroy(() => {
        res.redirect("/login");
      });
      return;
    }

    req.session.user = serializeCustomer(customer);
    const request = await getPurchaseRequest(String(req.params.id || ""), sessionUser.id);
    if (!request) {
      throw new HttpError("درخواست پیدا نشد.", 404);
    }

    res.render("purchase-request-detail", {
      title: request.title || "جزئیات درخواست",
      page: "purchase-requests",
      request,
      dealStatusLabel,
      dealStatusClass,
      invoiceKindClass,
      faNumber,
    });
  })
);

router.get(
  "/purchase-requests/:id/expert-photo",
  requireCustomer,
  asyncHandler(async (req, res) => {
    const sessionUser = req.session.user;
    if (!sessionUser) {
      res.redirect(DIDAR_NO_PICTURE_URL);
      return;
    }

    const path = await getDealOwnerPicturePath(String(req.params.id || ""), sessionUser.id);
    const picture = path ? await fetchDidarUserPicture(path) : null;
    if (!picture) {
      res.redirect(DIDAR_NO_PICTURE_URL);
      return;
    }

    res.setHeader("Content-Type", picture.contentType);
    res.setHeader("Cache-Control", "private, max-age=3600");
    res.send(picture.buffer);
  })
);

router.get(
  "/deal-files/:requestId/:fileId/:token",
  asyncHandler(async (req, res) => {
    const record = await PurchaseRequest.findById(String(req.params.requestId || "")).lean();
    if (!record) {
      throw new HttpError("درخواست پیدا نشد.", 404);
    }

    const attachments = Array.isArray((record as { attachments?: unknown }).attachments)
      ? ((record as { attachments: PurchaseAttachment[] }).attachments)
      : [];
    const file = attachments.find(
      (item) =>
        String(item.id) === String(req.params.fileId || "") &&
        String(item.token || "") === String(req.params.token || "")
    );
    if (!file?.storedName) {
      throw new HttpError("فایل پیدا نشد.", 404);
    }

    await sendPurchaseAttachment(res, String(record._id), file);
  })
);

router.get(
  "/purchase-requests/:id/files/:fileId",
  requireCustomer,
  asyncHandler(async (req, res) => {
    const sessionUser = req.session.user;
    if (!sessionUser) {
      res.redirect("/login");
      return;
    }

    const record = await PurchaseRequest.findOne({
      _id: String(req.params.id || ""),
      customerMongoId: sessionUser.id,
    }).lean();
    if (!record) {
      throw new HttpError("درخواست پیدا نشد.", 404);
    }

    const attachments = Array.isArray((record as { attachments?: unknown }).attachments)
      ? ((record as { attachments: PurchaseAttachment[] }).attachments)
      : [];
    const file = attachments.find((item) => String(item.id) === String(req.params.fileId || ""));
    if (!file?.storedName) {
      throw new HttpError("فایل پیدا نشد.", 404);
    }

    await sendPurchaseAttachment(res, String(record._id), file);
  })
);

router.get("/invoices", requireCustomer, (_req, res) => {
  res.redirect("/purchase-requests");
});

async function renderAccount(req: Request, res: Response, extra: Record<string, unknown> = {}): Promise<void> {
  const sessionUser = req.session.user;
  if (!sessionUser) {
    res.redirect("/login");
    return;
  }

  if (sessionUser.role === CUSTOMER_ROLE) {
    const customer = await DidarCustomer.findById(sessionUser.id).lean();
    if (!customer || !isDidarTrue((customer as Record<string, unknown>).CanAccessToPanel)) {
      req.session.destroy(() => {
        res.redirect("/login");
      });
      return;
    }

    req.session.user = serializeCustomer(customer);
    res.render("account", {
      title: "تنظیمات حساب",
      page: "account",
      accountKind: "customer",
      accountError: extra.accountError || null,
      accountForm: extra.accountForm || resolvedCustomerAccount(customer),
    });
    return;
  }

  if (sessionUser.role === EXPERT_ROLE) {
    if (!config.expertPanelEnabled) {
      req.session.destroy(() => {
        res.redirect("/login");
      });
      return;
    }

    const expert = await DidarUser.findById(sessionUser.id).lean();
    if (!expert || !(await expertHasPanelAccess(String(expert._id || sessionUser.id)))) {
      req.session.destroy(() => {
        res.redirect("/login");
      });
      return;
    }

    const record = expert as Record<string, unknown>;
    req.session.user = serializeExpert(expert);
    res.render("account", {
      title: "تنظیمات حساب",
      page: "account",
      accountKind: "expert",
      accountError: extra.accountError || null,
      accountForm: extra.accountForm || {
        fullName: String(record.DisplayName || record.Email || record.UserName || ""),
        email: String(record.Email || record.UserName || ""),
        mobile: String(record.MobilePhone || ""),
        username: String(record.Email || record.UserName || ""),
        firstName: "",
        lastName: "",
        workPhone: String(record.WorkPhone || ""),
        city: "",
        address: "",
        displayName: String(record.DisplayName || record.UserName || "کارشناس"),
      },
    });
    return;
  }

  const member = await Member.findById(sessionUser.id);
  if (!member) {
    req.session.destroy(() => {
      res.redirect("/login");
    });
    return;
  }

  req.session.user = serializeMember(member);
  res.render("account", {
    title: "تنظیمات حساب",
    page: "account",
    accountKind: "member",
    accountError: extra.accountError || null,
    accountForm: extra.accountForm || {
      fullName: member.fullName,
      email: member.email || "",
      mobile: member.mobile || "",
      username: member.username,
      firstName: "",
      lastName: "",
      workPhone: "",
      city: "",
      address: "",
      displayName: member.fullName,
    },
  });
}

router.get(
  "/account",
  requireAuth,
  asyncHandler(async (req, res) => {
    await renderAccount(req, res);
  })
);

router.post(
  "/account/profile",
  requireAuth,
  asyncHandler(async (req, res) => {
    const sessionUser = req.session.user;
    if (!sessionUser) {
      res.redirect("/login");
      return;
    }

    function fail(message: string, accountForm: Record<string, unknown>): void {
      void renderAccount(req, res, { accountForm, accountError: message });
    }

    if (sessionUser.role === EXPERT_ROLE) {
      req.session.flash = { type: "ok", message: "مشخصات کارشناس از دیدار خوانده می‌شود." };
      res.redirect("/account");
      return;
    }

    if (sessionUser.role === CUSTOMER_ROLE) {
      const firstName = clipText(bodyString(req, "firstName"), 40);
      const lastName = clipText(bodyString(req, "lastName"), 40);
      const email = clipText(bodyString(req, "email").toLowerCase(), 120);
      let mobile = normalizeMobile(bodyValue(req, "mobile")).replace(/\D/g, "");
      if (mobile.startsWith("98") && mobile.length >= 12) {
        mobile = `0${mobile.slice(-10)}`;
      } else if (mobile.length === 10 && mobile.startsWith("9")) {
        mobile = `0${mobile}`;
      }
      const workPhone = clipText(toEnglishDigits(bodyString(req, "workPhone")).replace(/[^\d+]/g, ""), 20);
      const city = clipText(bodyString(req, "city"), 60);
      const address = clipText(bodyString(req, "address"), 200);
      const accountForm = { firstName, lastName, email, mobile, workPhone, city, address, username: sessionUser.username, displayName: `${firstName} ${lastName}`.trim() };

      if (!firstName || !lastName) {
        fail("نام و نام خانوادگی را وارد کنید.", accountForm);
        return;
      }

      if (email && !email.includes("@")) {
        fail("ایمیل معتبر وارد کنید.", accountForm);
        return;
      }

      if (mobile && !/^09\d{9}$/.test(mobile)) {
        fail("شماره موبایل باید با ۰۹ شروع شود و ۱۱ رقم باشد.", accountForm);
        return;
      }

      const customerDoc = await DidarCustomer.findById(sessionUser.id).lean();
      if (!customerDoc) {
        fail("ذخیره مشخصات انجام نشد.", accountForm);
        return;
      }

      const didarId = String((customerDoc as { Id?: unknown }).Id || "").trim();
      if (!didarId) {
        fail("شناسه مشتری در دیدار پیدا نشد.", accountForm);
        return;
      }

      try {
        await updateDidarPersonProfile(didarId, { firstName, lastName, email, mobile, workPhone, city, address }, customerDoc as Record<string, unknown>);
      } catch (err) {
        fail(getErrorMessage(err, "ذخیره مشخصات در دیدار انجام نشد."), accountForm);
        return;
      }

      const saved = await updateCustomerAccount(sessionUser.id, { firstName, lastName, email, mobile, workPhone, city, address });
      if (!saved) {
        fail("ذخیره مشخصات انجام نشد.", accountForm);
        return;
      }

      const customer = await DidarCustomer.findById(sessionUser.id).lean();
      if (customer) {
        req.session.user = serializeCustomer(customer);
      }
      req.session.flash = { type: "ok", message: "مشخصات حساب در باشگاه و دیدار ذخیره شد." };
      res.redirect("/account");
      return;
    }

    const fullName = clipText(bodyString(req, "fullName"), 80);
    const email = clipText(bodyString(req, "email").toLowerCase(), 120);
    const mobile = normalizeMobile(bodyValue(req, "mobile"));
    const accountForm = {
      fullName,
      email,
      mobile,
      username: sessionUser.username,
      firstName: "",
      lastName: "",
      workPhone: "",
      city: "",
      address: "",
      displayName: fullName,
    };

    if (!fullName || !email || !mobile) {
      fail("نام، ایمیل و موبایل را کامل کنید.", accountForm);
      return;
    }

    if (!email.includes("@")) {
      fail("ایمیل معتبر وارد کنید.", accountForm);
      return;
    }

    if (!/^09\d{9}$/.test(mobile)) {
      fail("شماره موبایل باید با ۰۹ شروع شود و ۱۱ رقم باشد.", accountForm);
      return;
    }

    const taken = await Member.findOne({
      _id: { $ne: sessionUser.id },
      $or: [{ email }, { mobile }],
    });
    if (taken) {
      fail("این ایمیل یا موبایل قبلاً ثبت شده است.", accountForm);
      return;
    }

    const member = await Member.findById(sessionUser.id);
    if (!member) {
      res.redirect("/login");
      return;
    }

    member.fullName = fullName;
    member.email = email;
    member.mobile = mobile;
    member.username = email;
    await member.save();
    req.session.user = serializeMember(member);
    req.session.flash = { type: "ok", message: "مشخصات حساب ذخیره شد." };
    res.redirect("/account");
  })
);

router.post(
  "/account/password",
  requireAuth,
  asyncHandler(async (req, res) => {
    const sessionUser = req.session.user;
    if (!sessionUser) {
      res.redirect("/login");
      return;
    }

    const currentPassword = bodyString(req, "currentPassword");
    const newPassword = bodyString(req, "newPassword");
    const confirmPassword = bodyString(req, "confirmPassword");

    function fail(message: string): void {
      req.session.flash = { type: "error", message };
      res.redirect("/account");
    }

    if (!currentPassword || !newPassword || !confirmPassword) {
      fail("هر سه فیلد رمز عبور را کامل کنید.");
      return;
    }

    if (newPassword.length < 8) {
      fail("رمز جدید باید حداقل ۸ کاراکتر باشد.");
      return;
    }

    if (newPassword !== confirmPassword) {
      fail("رمز جدید و تکرار آن یکسان نیستند.");
      return;
    }

    if (sessionUser.role === CUSTOMER_ROLE) {
      const ok = await updateCustomerPassword(sessionUser.id, currentPassword, newPassword);
      if (!ok) {
        fail("رمز فعلی نادرست است.");
        return;
      }
      req.session.flash = { type: "ok", message: "رمز عبور ذخیره شد." };
      res.redirect("/account");
      return;
    }

    if (sessionUser.role === EXPERT_ROLE) {
      const ok = await updateExpertPassword(sessionUser.id, currentPassword, newPassword);
      if (!ok) {
        fail("رمز فعلی نادرست است.");
        return;
      }
      req.session.flash = { type: "ok", message: "رمز عبور ذخیره شد." };
      res.redirect("/account");
      return;
    }

    const member = await Member.findById(sessionUser.id).select("+password");
    if (!member) {
      res.redirect("/login");
      return;
    }

    const matches = await comparePassword(currentPassword, member.password);
    if (!matches) {
      fail("رمز فعلی نادرست است.");
      return;
    }

    member.password = newPassword;
    await member.save();
    req.session.flash = { type: "ok", message: "رمز عبور ذخیره شد." };
    res.redirect("/account");
  })
);

router.get(
  "/developer",
  requireDeveloper,
  asyncHandler(async (_req, res) => {
    const [memberCount, activeCount, developerCount, customerCount, productCount, dealCount] = await Promise.all([
      Member.countDocuments(),
      Member.countDocuments({ isActive: true }),
      Member.countDocuments({ role: ROLES.DEVELOPER }),
      DidarCustomer.countDocuments(),
      DidarProduct.countDocuments({ source: "didar" }),
      DidarDeal.countDocuments(),
    ]);

    res.render("developer", {
      title: "توسعه‌دهنده",
      page: "developer",
      stats: {
        memberCount,
        activeCount,
        developerCount,
        customerCount,
        productCount,
        dealCount,
      },
    });
  })
);

router.get(
  "/developer/members/photo",
  requireDeveloper,
  asyncHandler(async (req, res) => {
    const path = didarUserPicPath(req.query.u);
    if (!path) {
      res.redirect(DIDAR_NO_PICTURE_URL);
      return;
    }

    try {
      const upstream = await fetch(`https://app.didar.me${path}`, {
        headers: { Accept: "image/*" },
        signal: AbortSignal.timeout(15000),
      });
      if (!upstream.ok) {
        res.redirect(DIDAR_NO_PICTURE_URL);
        return;
      }

      const contentType = upstream.headers.get("content-type") || "image/jpeg";
      if (!contentType.startsWith("image/")) {
        res.redirect(DIDAR_NO_PICTURE_URL);
        return;
      }

      const buffer = Buffer.from(await upstream.arrayBuffer());
      res.setHeader("Content-Type", contentType);
      res.setHeader("Cache-Control", "private, max-age=3600");
      res.send(buffer);
    } catch {
      res.redirect(DIDAR_NO_PICTURE_URL);
    }
  })
);

router.get(
  "/developer/members/data",
  requireDeveloper,
  asyncHandler(async (req, res) => {
    const pageQuery = parseGridPage(req);
    const { rows, total, page, limit } = await pagedDidarFind(
      DidarUser,
      didarSearchFilter(pageQuery.q, ["DisplayName", "UserName", "Code", "Email", "Id"]),
      { ...gridProjection(USER_GRID_KEYS), IsOwner: 1, HasPicture: 1, PictureUrl: 1 },
      { DisplayName: 1, UserName: 1, Id: 1 },
      pageQuery
    );

    res.json({
      ok: true,
      total,
      page,
      limit,
      rows: rows.map((item) => {
        const view = toDidarView(item);
        return {
          ...pickDidarRow(view, USER_GRID_KEYS),
          pictureUrl: didarUserPictureUrl(view),
          IsOwner: isDidarTrue(view.IsOwner),
        };
      }),
    });
  })
);

router.get(
  "/developer/members/data/:id",
  requireDeveloper,
  asyncHandler(async (req, res) => {
    const record = await findDidarUserByPanelId(String(req.params.id || ""));

    if (!record) {
      res.status(404).json({ ok: false, message: "کاربر پیدا نشد." });
      return;
    }

    const lean = record.toObject();
    const view = await hydrateDidarRecord(toDidarView(lean));
    const access = await ensureExpertAccess(lean);
    res.json({
      ok: true,
      title: String(view.DisplayName || view.UserName || "کاربر دیدار"),
      fields: detailFields(view).filter(
        (field) => !["password", "passwordHash", "lastPanelLogin", "baleChatId"].includes(field.key)
      ),
      profile: didarProfile(view),
      expertAccess: access,
      baleChatId: expertBaleChatId(lean),
    });
  })
);

router.post(
  "/developer/members/data/:id/bale",
  requireDeveloper,
  asyncHandler(async (req, res) => {
    const id = String(req.params.id || "");
    const record = await findDidarUserByPanelId(id);
    if (!record) {
      res.status(404).json({ ok: false, message: "کاربر پیدا نشد." });
      return;
    }

    if (!req.body || typeof req.body !== "object" || !("baleChatId" in req.body)) {
      res.status(400).json({ ok: false, message: "مقدار آیدی بله ارسال نشد." });
      return;
    }

    const raw = normalizeBaleChatId(bodyString(req, "baleChatId"));
    if (raw && !/^-?\d+$/.test(raw) && !/^@[A-Za-z0-9_]{3,32}$/.test(raw)) {
      res.status(400).json({
        ok: false,
        message: "آیدی بله باید عددی (chat_id) یا نام کاربری کانال با @ باشد.",
      });
      return;
    }

    const baleChatId = await setExpertBaleChatId(id, raw);
    res.json({
      ok: true,
      baleChatId,
      message: baleChatId ? "آیدی بله ذخیره شد." : "آیدی بله پاک شد.",
    });
  })
);

router.get(
  "/developer/members",
  requireDeveloper,
  asyncHandler(async (_req, res) => {
    const [members, settings, totalUsers, activeCount] = await Promise.all([
      Member.find().sort({ createdAt: -1 }).lean(),
      getDeveloperSettings(),
      DidarUser.countDocuments(),
      DidarUser.countDocuments({ IsDisabled: { $ne: true } }),
    ]);

    res.render("members", {
      title: "کاربران",
      page: "members",
      members,
      settings,
      totalUsers,
      activeCount,
      gridConfig: {
        rowsUrl: "/developer/members/data",
        detailUrl: "/developer/members/data/",
        columns: gridColumns(USER_GRID_KEYS),
        emptyText: "هنوز کاربری سینک نشده",
        actionLabel: "ویرایش",
        entityLabel: "کاربر",
      },
    });
  })
);

router.post(
  "/developer/members/data/:id/access",
  requireDeveloper,
  asyncHandler(async (req, res) => {
    const id = String(req.params.id || "");
    const reset = Boolean(bodyValue(req, "resetPassword"));
    const record = await DidarUser.findOne({ Id: id }).lean();
    if (!record) {
      res.status(404).json({ ok: false, message: "کاربر پیدا نشد." });
      return;
    }
    const access = reset ? await resetExpertPassword(id) : await ensureExpertAccess(record);

    if (!access) {
      res.status(404).json({ ok: false, message: "کاربر پیدا نشد." });
      return;
    }

    res.json({ ok: true, expertAccess: access });
  })
);

router.get(
  "/developer/members/sync/status",
  requireDeveloper,
  (_req, res) => {
    res.json({ ok: true, ...getDidarSyncProgress("users") });
  }
);

router.post("/developer/members/sync", requireDeveloper, didarSyncPost("users", "/developer/members", "سینک کاربران با دیدار انجام نشد."));

router.get(
  "/developer/companies/data",
  requireDeveloper,
  asyncHandler(async (req, res) => {
    const pageQuery = parseGridPage(req);
    const { rows, total, page, limit } = await pagedDidarFind(
      DidarCompany,
      didarSearchFilter(pageQuery.q, [
        "CompanyName",
        "DisplayName",
        "Code",
        "CustomerCode",
        "Email",
        "MobilePhone",
        "WorkPhone",
        "CityTitle",
        "Id",
      ]),
      gridProjection(COMPANY_GRID_KEYS),
      { CompanyName: 1, DisplayName: 1, Id: 1 },
      pageQuery
    );

    res.json({
      ok: true,
      total,
      page,
      limit,
      rows: rows.map((item) => pickDidarRow(toDidarView(item), COMPANY_GRID_KEYS)),
    });
  })
);

router.get(
  "/developer/companies/data/:id",
  requireDeveloper,
  asyncHandler(async (req, res) => {
    const record = await DidarCompany.findOne({ Id: String(req.params.id || "") }).lean();

    if (!record) {
      res.status(404).json({ ok: false, message: "شرکت پیدا نشد." });
      return;
    }

    const view = await hydrateDidarRecord(toDidarView(record));
    res.json({
      ok: true,
      title: String(view.CompanyName || view.DisplayName || "شرکت دیدار"),
      fields: detailFields(view),
      profile: didarProfile(view),
    });
  })
);

router.get(
  "/developer/companies",
  requireDeveloper,
  asyncHandler(async (_req, res) => {
    const [total, settings] = await Promise.all([
      DidarCompany.countDocuments(),
      getDeveloperSettings(),
    ]);

    res.render("companies", {
      title: "شرکت‌ها",
      page: "companies",
      settings,
      total,
      gridConfig: {
        rowsUrl: "/developer/companies/data",
        detailUrl: "/developer/companies/data/",
        columns: gridColumns(COMPANY_GRID_KEYS),
        emptyText: "هنوز شرکتی سینک نشده",
        actionLabel: "جزئیات",
        entityLabel: "شرکت",
      },
    });
  })
);

router.get(
  "/developer/companies/sync/status",
  requireDeveloper,
  (_req, res) => {
    res.json({ ok: true, ...getDidarSyncProgress("companies") });
  }
);

router.post("/developer/companies/sync", requireDeveloper, didarSyncPost("companies", "/developer/companies", "سینک شرکت‌ها با دیدار انجام نشد."));

router.get(
  "/developer/customers/data",
  requireDeveloper,
  asyncHandler(async (req, res) => {
    const pageQuery = parseGridPage(req);
    const { rows, total, page, limit } = await pagedDidarFind(
      DidarCustomer,
      didarSearchFilter(pageQuery.q, [
        "DisplayName",
        "FirstName",
        "LastName",
        "Code",
        "CustomerCode",
        "Email",
        "MobilePhone",
        "WorkPhone",
        "CityTitle",
        "username",
        "Id",
      ]),
      gridProjection(CUSTOMER_GRID_KEYS),
      { DisplayName: 1, LastName: 1, Id: 1 },
      pageQuery
    );

    res.json({
      ok: true,
      total,
      page,
      limit,
      rows: rows.map((item) => pickDidarRow(toDidarView(item), CUSTOMER_GRID_KEYS)),
    });
  })
);

router.get(
  "/developer/customers/data/:id",
  requireDeveloper,
  asyncHandler(async (req, res) => {
    const record = await DidarCustomer.findOne({ Id: String(req.params.id || "") }).lean();

    if (!record) {
      res.status(404).json({ ok: false, message: "مشتری پیدا نشد." });
      return;
    }

    const access = await ensureCustomerAccess(record);
    const view = await hydrateDidarRecord(toDidarView(record));
    const ownerId = ownerIdFromRecord(view);
    const ownerDoc = ownerId
      ? await DidarUser.findOne({ $or: [{ Id: ownerId }, { UserId: ownerId }] }).lean()
      : null;

    res.json({
      ok: true,
      title: String(view.DisplayName || `${view.FirstName || ""} ${view.LastName || ""}`.trim() || "مشتری دیدار"),
      fields: detailFields(view).filter((field) => !["Owner", "OwnerId", "OwnerId_Old"].includes(field.key)),
      profile: didarProfile(view),
      owner: ownerDoc ? didarOwnerCard(toDidarView(ownerDoc)) : ownerId ? missingOwnerCard(ownerId) : null,
      access,
    });
  })
);

router.post(
  "/developer/customers/data/:id/access",
  requireDeveloper,
  asyncHandler(async (req, res) => {
    const id = String(req.params.id || "");
    const reset = Boolean(bodyValue(req, "resetPassword"));
    const access = reset
      ? await resetCustomerPassword(id)
      : Object.prototype.hasOwnProperty.call(req.body || {}, "CanAccessToPanel")
        ? await setCustomerPanelAccess(id, isDidarTrue(bodyValue(req, "CanAccessToPanel")))
        : await ensureCustomerAccessByDidarId(id);

    if (!access) {
      res.status(404).json({ ok: false, message: "مشتری پیدا نشد." });
      return;
    }

    res.json({ ok: true, access });
  })
);

router.get(
  "/developer/customers",
  requireDeveloper,
  asyncHandler(async (_req, res) => {
    const [total, settings] = await Promise.all([
      DidarCustomer.countDocuments(),
      getDeveloperSettings(),
    ]);

    res.render("customers", {
      title: "مشتریان",
      page: "customers",
      settings,
      total,
      gridConfig: {
        rowsUrl: "/developer/customers/data",
        detailUrl: "/developer/customers/data/",
        columns: gridColumns(CUSTOMER_GRID_KEYS),
        emptyText: "هنوز مشتری‌ای سینک نشده",
        actionLabel: "جزئیات",
        entityLabel: "مشتری",
      },
    });
  })
);

router.get(
  "/developer/customers/sync/status",
  requireDeveloper,
  (_req, res) => {
    res.json({ ok: true, ...getDidarSyncProgress("customers") });
  }
);

router.post("/developer/customers/sync", requireDeveloper, didarSyncPost("customers", "/developer/customers", "سینک مشتریان با دیدار انجام نشد."));

router.get(
  "/developer/products/data",
  requireDeveloper,
  asyncHandler(async (req, res) => {
    const pageQuery = parseGridPage(req);
    const { rows, total, page, limit } = await pagedDidarFind(
      DidarProduct,
      {
        ...DIDAR_PRODUCT_FILTER,
        ...didarSearchFilter(pageQuery.q, ["Title", "Code", "ItemTitle", "ItemCode", "Unit", "Description", "CategoryTitle", "ProductCategoryTitle", "Id"]),
      },
      gridProjection(PRODUCT_GRID_KEYS),
      { Title: 1, Code: 1, Id: 1 },
      pageQuery
    );

    res.json({
      ok: true,
      total,
      page,
      limit,
      rows: rows.map((item) => pickDidarRow(toDidarView(item), PRODUCT_GRID_KEYS)),
    });
  })
);

router.get(
  "/developer/products/data/:id",
  requireDeveloper,
  asyncHandler(async (req, res) => {
    const record = await DidarProduct.findOne({ Id: String(req.params.id || "") }).lean();

    if (!record) {
      res.status(404).json({ ok: false, message: "محصول پیدا نشد." });
      return;
    }

    const view = await hydrateDidarRecord(toDidarView(record));
    res.json({
      ok: true,
      title: String(view.Title || view.ItemTitle || view.Code || view.ItemCode || "محصول دیدار"),
      fields: detailFields(view),
      profile: didarProfile(view),
    });
  })
);

router.get(
  "/developer/products",
  requireDeveloper,
  asyncHandler(async (_req, res) => {
    const [total, settings] = await Promise.all([
      DidarProduct.countDocuments(DIDAR_PRODUCT_FILTER),
      getDeveloperSettings(),
    ]);

    res.render("products", {
      title: "محصولات",
      page: "products",
      settings,
      total,
      gridConfig: {
        rowsUrl: "/developer/products/data",
        detailUrl: "/developer/products/data/",
        columns: gridColumns(PRODUCT_GRID_KEYS),
        emptyText: "هنوز محصولی سینک نشده",
        actionLabel: "جزئیات",
        entityLabel: "محصول",
      },
    });
  })
);

router.get(
  "/developer/products/sync/status",
  requireDeveloper,
  (_req, res) => {
    res.json({ ok: true, ...getDidarSyncProgress("products") });
  }
);

router.post("/developer/products/sync", requireDeveloper, didarSyncPost("products", "/developer/products", "سینک محصولات با دیدار انجام نشد."));

router.get(
  "/developer/deals/data",
  requireDeveloper,
  asyncHandler(async (req, res) => {
    const pageQuery = parseGridPage(req);
    const { rows, total, page, limit } = await pagedDidarFind(
      DidarDeal,
      didarSearchFilter(pageQuery.q, ["Title", "Code", "PersonName", "CompanyName", "OwnerName", "Description", "Id"]),
      gridProjection(DEAL_GRID_KEYS),
      { RegisterTime: -1, Id: 1 },
      pageQuery
    );

    res.json({
      ok: true,
      total,
      page,
      limit,
      rows: rows.map((item) => pickDidarRow(toDidarView(item), DEAL_GRID_KEYS)),
    });
  })
);

router.get(
  "/developer/deals/data/:id",
  requireDeveloper,
  asyncHandler(async (req, res) => {
    const record = await DidarDeal.findOne({ Id: String(req.params.id || "") }).lean();

    if (!record) {
      res.status(404).json({ ok: false, message: "معامله پیدا نشد." });
      return;
    }

    const view = await hydrateDidarRecord(toDidarView(record));
    res.json({
      ok: true,
      title: String(view.Title || view.Code || "معامله دیدار"),
      fields: detailFields(view),
      profile: didarProfile(view),
    });
  })
);

router.get(
  "/developer/deals",
  requireDeveloper,
  asyncHandler(async (_req, res) => {
    const [total, settings] = await Promise.all([DidarDeal.countDocuments(), getDeveloperSettings()]);

    res.render("deals", {
      title: "معاملات",
      page: "deals",
      settings,
      total,
      gridConfig: {
        rowsUrl: "/developer/deals/data",
        detailUrl: "/developer/deals/data/",
        manageUrl: "/developer/deal/",
        columns: gridColumns(DEAL_GRID_KEYS),
        emptyText: "هنوز معامله‌ای سینک نشده",
        actionLabel: "مدیریت",
        entityLabel: "معامله",
      },
    });
  })
);

router.get(
  "/developer/deals/sync/status",
  requireDeveloper,
  (_req, res) => {
    res.json({ ok: true, ...getDidarSyncProgress("deals") });
  }
);

router.post("/developer/deals/sync", requireDeveloper, didarSyncPost("deals", "/developer/deals", "سینک معاملات با دیدار انجام نشد."));

router.get(
  "/developer/deal/:id",
  requireDeveloper,
  asyncHandler(async (req, res) => {
    const deal = await loadDealWorkspace(String(req.params.id || ""));
    if (!deal) {
      throw new HttpError("معامله پیدا نشد.", 404);
    }

    res.render("expert-deal", {
      title: (deal.didar && deal.didar.title) || "جزئیات معامله",
      page: "deals",
      deal,
      invoiceKindClass,
      faNumber,
      canManageDeal: true,
      dealWorkspace: {
        roleLabel: "مدیریت",
        backHref: "/developer/deals",
        backLabel: "بازگشت به معاملات",
        catalogUrl: "/staff/catalog",
        itemsAction: `/developer/deal/${deal.id}/items`,
        invoiceAction: `/developer/deal/${deal.id}/invoices`,
      },
    });
  })
);

router.post(
  "/developer/deal/:id/items",
  requireDeveloper,
  asyncHandler(async (req, res) => {
    const redirectTo = `/developer/deal/${encodeURIComponent(String(req.params.id || ""))}`;
    try {
      const deal = await loadDealWorkspace(String(req.params.id || ""));
      if (!deal) {
        throw new HttpError("معامله پیدا نشد.", 404);
      }
      await updateDealOrder(deal.id, bodyValue(req, "items"));
      finishDealAction(req, res, true, "اقلام سفارش در دیدار به‌روز شد.", redirectTo);
    } catch (err) {
      finishDealAction(req, res, false, getErrorMessage(err, "ویرایش سفارش انجام نشد."), redirectTo);
    }
  })
);

router.post(
  "/developer/deal/:id/invoices",
  requireDeveloper,
  asyncHandler(async (req, res) => {
    const redirectTo = `/developer/deal/${encodeURIComponent(String(req.params.id || ""))}`;
    try {
      const deal = await loadDealWorkspace(String(req.params.id || ""));
      if (!deal) {
        throw new HttpError("معامله پیدا نشد.", 404);
      }
      const kind = documentKindFrom(bodyValue(req, "kind"));
      await issueDealDocument(deal.id, kind, {}, {
        expireDays: Number(bodyValue(req, "expireDays")),
        note: bodyString(req, "note"),
        items: bodyValue(req, "items"),
      });
      finishDealAction(req, res, true, kind === "invoice" ? "فاکتور در دیدار صادر شد." : "پیش‌فاکتور در دیدار صادر شد.", redirectTo);
    } catch (err) {
      finishDealAction(req, res, false, getErrorMessage(err, "صدور سند انجام نشد."), redirectTo);
    }
  })
);

async function requireBaleConfigured(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (!(await isBaleConfigured())) {
    const message = "ابتدا توکن ربات بله را در تنظیمات پنل ذخیره کنید.";
    if (wantsJson(req)) {
      res.status(403).json({ ok: false, message });
      return;
    }
    req.session.flash = { type: "error", message };
    res.redirect("/developer/settings");
    return;
  }

  next();
}

router.get(
  "/developer/bale-messenger/users",
  requireDeveloper,
  requireBaleConfigured,
  asyncHandler(async (req, res) => {
    const query = parseBaleUserQuery({
      q: req.query.q,
      phone: req.query.phone,
      chatId: req.query.chatId,
      step: req.query.step,
      page: req.query.usersPage ?? req.query.page,
      limit: req.query.usersLimit ?? req.query.limit,
    });
    res.json({ ok: true, ...(await listBaleUsersPaged(query)) });
  })
);

router.get(
  "/developer/bale-messenger/messages",
  requireDeveloper,
  requireBaleConfigured,
  asyncHandler(async (req, res) => {
    const query = parseBaleMessageQuery({
      direction: req.query.direction,
      status: req.query.status,
      chatId: req.query.chatId,
      q: req.query.q,
      hideCommands: req.query.hideCommands ?? "1",
      page: req.query.page,
      limit: req.query.limit,
    });
    res.json({ ok: true, ...(await listBaleMessagesPaged(query)) });
  })
);

router.get(
  "/developer/bale-messenger",
  requireDeveloper,
  requireBaleConfigured,
  asyncHandler(async (req, res) => {
    const query = parseBaleMessageQuery({
      direction: req.query.direction,
      status: req.query.status,
      chatId: req.query.chatId,
      q: req.query.q,
      hideCommands: req.query.hideCommands ?? "1",
      page: req.query.page,
      limit: req.query.limit,
    });
    const history = await listBaleMessagesPaged(query);
    const usersQuery = parseBaleUserQuery({
      page: req.query.usersPage,
      limit: req.query.usersLimit,
    });
    const users = await listBaleUsersPaged(usersQuery);
    const supportChatId = await getBaleSupportChatId();
    const publicBaseUrl = config.publicUrl || resolvePublicBaseUrl(req, config.publicUrl, config.port, devUrlScheme(config.devHttps));
    const webhook = await getBaleWebhookStatus(publicBaseUrl);

    res.render("bale-messenger", {
      title: "پیامرسان بله",
      page: "bale-messenger",
      history,
      users,
      supportChatId,
      webhook,
      publicBaseUrl,
      filters: {
        direction: query.direction || "",
        status: query.status || "",
        chatId: query.chatId || "",
        q: query.q || "",
        hideCommands: query.hideCommands,
      },
      userFilters: {
        q: usersQuery.q || "",
        phone: usersQuery.phone || "",
        chatId: usersQuery.chatId || "",
        step: usersQuery.step || "",
      },
    });
  })
);

router.post(
  "/developer/bale-messenger/support-account",
  requireDeveloper,
  requireBaleConfigured,
  asyncHandler(async (req, res) => {
    const clear = bodyString(req, "clear") === "1";
    const raw = normalizeBaleChatId(bodyString(req, "supportChatId"));
    const supportChatId = clear ? "" : raw;
    await setBaleSupportChatId(supportChatId);
    const message = supportChatId
      ? "آیدی اکانت پشتیبانی ذخیره شد. پیام‌های دریافتی مشتریان از طریق ربات به این اکانت ارسال می‌شوند."
      : "آیدی اکانت پشتیبانی پاک شد.";
    if (wantsJson(req)) {
      res.json({ ok: true, message, supportChatId });
      return;
    }
    req.session.flash = { type: "ok", message };
    res.redirect("/developer/bale-messenger");
  })
);

router.post(
  "/developer/bale-messenger/send",
  requireDeveloper,
  requireBaleConfigured,
  asyncHandler(async (req, res) => {
    const chatId = bodyString(req, "chatId").trim();
    const text = bodyString(req, "text").trim();

    if (!chatId || !text) {
      const message = "شناسه گفتگو و متن پیام الزامی است.";
      if (wantsJson(req)) {
        res.status(400).json({ ok: false, message });
        return;
      }
      req.session.flash = { type: "error", message };
      res.redirect("/developer/bale-messenger");
      return;
    }

    try {
      const item = await sendBaleMessage({
        chatId,
        text,
        sentBy: req.session.user,
      });
      const message = "پیام در بله ارسال شد.";
      if (wantsJson(req)) {
        res.json({ ok: true, message, item });
        return;
      }
      req.session.flash = { type: "ok", message };
    } catch (err) {
      const message = getErrorMessage(err, "ارسال پیام انجام نشد.");
      if (wantsJson(req)) {
        res.status(400).json({
          ok: false,
          message,
          item: err instanceof BaleSendError ? err.item : null,
        });
        return;
      }
      req.session.flash = { type: "error", message };
    }

    res.redirect("/developer/bale-messenger");
  })
);

router.post(
  "/developer/bale-messenger/webhook",
  requireDeveloper,
  requireBaleConfigured,
  asyncHandler(async (req, res) => {
    const publicBaseUrl = config.publicUrl || resolvePublicBaseUrl(req, config.publicUrl, config.port, devUrlScheme(config.devHttps));
    try {
      const registered = await registerBaleWebhook(publicBaseUrl);
      const webhook = await getBaleWebhookStatus(publicBaseUrl);
      const message = `Webhook بله ثبت شد: ${registered.url}`;
      if (wantsJson(req)) {
        res.json({ ok: true, message, webhook, url: registered.url });
        return;
      }
      req.session.flash = { type: "ok", message };
    } catch (err) {
      const message = getErrorMessage(err, "ثبت webhook انجام نشد.");
      if (wantsJson(req)) {
        res.status(400).json({ ok: false, message });
        return;
      }
      req.session.flash = { type: "error", message };
    }
    res.redirect("/developer/bale-messenger");
  })
);

router.post(
  "/developer/bale-messenger/sync",
  requireDeveloper,
  requireBaleConfigured,
  asyncHandler(async (req, res) => {
    try {
      const publicBaseUrl = config.publicUrl || resolvePublicBaseUrl(req, config.publicUrl, config.port, devUrlScheme(config.devHttps));
      const result = await syncBaleMessenger(publicBaseUrl);
      const parts: string[] = [];
      if (result.users.merged > 0) {
        parts.push(`${result.users.merged.toLocaleString("fa-IR")} کاربر تکراری ادغام شد.`);
      }
      if (result.users.created > 0 || result.users.updated > 0) {
        parts.push(
          `${result.users.total.toLocaleString("fa-IR")} کاربر بله (${result.users.created.toLocaleString("fa-IR")} جدید، ${result.users.updated.toLocaleString("fa-IR")} بروزرسانی).`
        );
      } else {
        parts.push("لیست کاربران بله بروزرسانی شد.");
      }
      if (result.webhook.active) {
        parts.push("Webhook فعال است.");
      } else if (result.webhook.publicUrlRequired) {
        parts.push("PUBLIC_URL را تنظیم کنید تا webhook فعال شود.");
      }
      const message = parts.join(" ");
      if (wantsJson(req)) {
        res.json({ ok: true, message, users: result.users, webhook: result.webhook });
        return;
      }
      req.session.flash = { type: "ok", message };
    } catch (err) {
      const message = getErrorMessage(err, "بروزرسانی پیام‌های دریافتی انجام نشد.");
      if (wantsJson(req)) {
        res.status(400).json({ ok: false, message });
        return;
      }
      req.session.flash = { type: "error", message };
    }

    res.redirect("/developer/bale-messenger");
  })
);

router.get(
  "/developer/settings",
  requireDeveloper,
  asyncHandler(async (_req, res) => {
    res.render("settings", {
      title: "تنظیمات پنل",
      page: "settings",
      settings: await getDeveloperSettings(),
    });
  })
);

router.post("/developer/settings/password", requireDeveloper, (_req, res) => {
  res.redirect("/account");
});

function saveApiKeyPost(
  field: string,
  setKey: (value: string) => Promise<unknown>,
  labels: { cleared: string; unchanged: string; tooLong: string; saved: string }
) {
  return asyncHandler(async (req: Request, res: Response) => {
    const clear = bodyString(req, "clear") === "1";
    const value = bodyString(req, field).trim();

    if (clear) {
      await setKey("");
      req.session.flash = { type: "ok", message: labels.cleared };
      res.redirect("/developer/settings");
      return;
    }

    if (!value) {
      req.session.flash = { type: "ok", message: labels.unchanged };
      res.redirect("/developer/settings");
      return;
    }

    if (value.length > 256) {
      req.session.flash = { type: "error", message: labels.tooLong };
      res.redirect("/developer/settings");
      return;
    }

    await setKey(value);
    req.session.flash = { type: "ok", message: labels.saved };
    res.redirect("/developer/settings");
  });
}

router.post(
  "/developer/settings/didar",
  requireDeveloper,
  saveApiKeyPost("didarApiKey", setDidarApiKey, {
    cleared: "کلید API دیدار پاک شد.",
    unchanged: "کلید API دیدار بدون تغییر ماند.",
    tooLong: "کلید API دیدار بیش از حد طولانی است.",
    saved: "کلید API دیدار ذخیره شد.",
  })
);

router.post(
  "/developer/settings/bale",
  requireDeveloper,
  asyncHandler(async (req, res) => {
    const clear = bodyString(req, "clear") === "1";
    const value = bodyString(req, "baleBotToken").trim();

    if (clear) {
      await deleteBaleWebhook();
      await setBaleBotToken("");
      req.session.flash = { type: "ok", message: "توکن ربات بله پاک شد." };
      res.redirect("/developer/settings");
      return;
    }

    if (!value) {
      req.session.flash = { type: "ok", message: "توکن ربات بله بدون تغییر ماند." };
      res.redirect("/developer/settings");
      return;
    }

    if (value.length > 256) {
      req.session.flash = { type: "error", message: "توکن ربات بله بیش از حد طولانی است." };
      res.redirect("/developer/settings");
      return;
    }

    try {
      const bot = await verifyBaleBotToken(value);
      await setBaleBotToken(value);
      const label = bot.username ? `@${bot.username}` : bot.firstName || "ربات";
      let webhookNote = "";
      if (config.publicUrl) {
        try {
          const registered = await registerBaleWebhook(config.publicUrl);
          webhookNote = ` Webhook: ${registered.url}`;
        } catch (err) {
          webhookNote = ` (${getErrorMessage(err, "ثبت webhook ناموفق")})`;
        }
      } else {
        webhookNote = " (PUBLIC_URL را برای webhook تنظیم کنید.)";
      }
      req.session.flash = { type: "ok", message: `توکن ربات بله ذخیره شد (${label}).${webhookNote}` };
    } catch (err) {
      req.session.flash = { type: "error", message: getErrorMessage(err, "توکن ربات بله نامعتبر است.") };
    }

    res.redirect("/developer/settings");
  })
);

router.post(
  "/developer/settings/sepidar",
  requireDeveloper,
  asyncHandler(async (req, res) => {
    const clear = bodyString(req, "clear") === "1";
    const clearPassword = bodyString(req, "clearPassword") === "1";

    if (clear) {
      await saveSepidarSettings({ clearAll: true });
      req.session.flash = { type: "ok", message: "اتصال سپیدار پاک شد." };
      res.redirect("/developer/settings");
      return;
    }

    if (clearPassword) {
      await saveSepidarSettings({ clearPassword: true });
      req.session.flash = { type: "ok", message: "رمز عبور سپیدار پاک شد." };
      res.redirect("/developer/settings");
      return;
    }

    const rawUrl = bodyString(req, "sepidarApiUrl");
    const apiUrl = parseHttpUrl(rawUrl);
    if (rawUrl.trim() && apiUrl === null) {
      req.session.flash = { type: "error", message: "آدرس API سپیدار نامعتبر است." };
      res.redirect("/developer/settings");
      return;
    }

    const apiKey = bodyString(req, "sepidarApiKey").trim();
    const password = bodyString(req, "sepidarApiPassword").trim();

    if (apiKey.length > 2048 || password.length > 2048) {
      req.session.flash = { type: "error", message: "توکن یا رمز سپیدار بیش از حد طولانی است." };
      res.redirect("/developer/settings");
      return;
    }

    if (!apiKey && !password && !rawUrl.trim()) {
      req.session.flash = { type: "ok", message: "تنظیمات سپیدار بدون تغییر ماند." };
      res.redirect("/developer/settings");
      return;
    }

    await saveSepidarSettings({
      apiUrl: apiUrl || undefined,
      apiKey,
      password,
    });
    req.session.flash = { type: "ok", message: "اتصال سپیدار ذخیره شد." };
    res.redirect("/developer/settings");
  })
);

router.post(
  "/developer/settings/didar-sync",
  requireDeveloper,
  asyncHandler(async (req, res) => {
    startDidarSync("users");
    req.session.flash = {
      type: "ok",
      message: "سینک کاربران دیدار شروع شد. پیشرفت را در صفحه کاربران ببینید.",
    };
    res.redirect("/developer/members");
  })
);

router.post(
  "/developer/settings/registration",
  requireDeveloper,
  asyncHandler(async (req, res) => {
    const enabled = bodyString(req, "enabled") === "1";
    await setRegistrationEnabled(enabled);
    req.session.flash = {
      type: "ok",
      message: enabled
        ? "ثبت‌نام فعال شد و در صفحه ورود نمایش داده می‌شود."
        : "ثبت‌نام غیرفعال شد و از ساختار ورود حذف شده است.",
    };
    res.redirect("/developer/settings");
  })
);

export default router;
