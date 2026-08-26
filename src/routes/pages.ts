import { Router, type Request, type Response } from "express";
import asyncHandler from "../middleware/asyncHandler";
import { requireAuth, requireDeveloper, requireCustomer, redirectIfAuthenticated } from "../middleware/auth";
import { Member, ROLES, serializeMember } from "../models/member";
import { comparePassword, normalizeMobile, toEnglishDigits } from "../utils/password";
import { panelStats, customerPanelStats } from "../utils/panel";
import { syncDidarUsers, syncDidarCompanies, syncDidarProducts, startCustomerSync, getCustomerSyncProgress } from "../utils/didar";
import { DidarUser } from "../models/didar-user";
import { DidarCompany } from "../models/didar-company";
import { DidarCustomer } from "../models/didar-customer";
import { DidarProduct } from "../models/didar-product";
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
  DIDAR_NO_PICTURE_URL,
  isDidarTrue,
  gridColumns,
  USER_GRID_KEYS,
  COMPANY_GRID_KEYS,
  CUSTOMER_GRID_KEYS,
  PRODUCT_GRID_KEYS,
} from "../utils/didar-view";
import { getDeveloperSettings, setRegistrationEnabled, setDidarApiKey, isRegistrationEnabled } from "../utils/settings";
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
import { CUSTOMER_ROLE } from "../types/user";
import { getErrorMessage } from "../utils/http-error";
import { parseGridPage, didarSearchFilter, pagedDidarFind } from "../utils/didar-grid-query";
import { fetchNewsPage } from "../utils/news";
import {
  loadPanelCustomer,
  listCatalog,
  listPurchaseRequests,
  createPurchaseRequest,
  dealStatusLabel,
  faNumber,
} from "../utils/purchase-request";

const router = Router();
const USERNAME_PATTERN = /^[a-z][a-z0-9._]{2,23}$/;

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

function normalizeUsername(value: unknown): string {
  return String(value || "")
    .trim()
    .toLowerCase();
}

function loginPayload(req: Request, extra: Record<string, unknown> = {}) {
  return {
    title: "ورود",
    page: "login",
    loginError: null as string | null,
    loginValues: { username: "" },
    captchaImage: attachCaptcha(req),
    ...extra,
  };
}

function registerPayload(req: Request, extra: Record<string, unknown> = {}) {
  return {
    title: "ثبت‌نام",
    page: "register",
    registerError: null as string | null,
    registerValues: { fullName: "", username: "", email: "", mobile: "" },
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
    res.render("panel", {
      title: "پنل",
      page: "panel",
      member: req.session.user,
      stats: customerPanelStats(),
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
    const loginId = toEnglishDigits(bodyValue(req, "username")).trim();
    const username = loginId.toLowerCase();
    const password = bodyString(req, "password");
    const captcha = bodyString(req, "captcha");
    const loginValues = { username: loginId };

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
          loginError: "نام کاربری، موبایل یا شناسه و رمز عبور را وارد کنید.",
          loginValues,
        })
      );
      return;
    }

    const member = await Member.findOne({ username }).select("+password");

    if (member) {
      if (!member.isActive) {
        registerAuthFailure(req);
        res.status(401).render(
          "login",
          loginPayload(req, {
            loginError: "نام کاربری یا رمز عبور نادرست است.",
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
            loginError: "نام کاربری یا رمز عبور نادرست است.",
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
      res.redirect("/");
      return;
    }

    registerAuthFailure(req);
    res.status(401).render(
      "login",
      loginPayload(req, {
        loginError: "نام کاربری یا رمز عبور نادرست است.",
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
    const username = normalizeUsername(bodyValue(req, "username"));
    const email = bodyString(req, "email").trim().toLowerCase();
    const mobile = normalizeMobile(bodyValue(req, "mobile"));
    const password = bodyString(req, "password");
    const captcha = bodyString(req, "captcha");
    const registerValues = { fullName, username, email, mobile };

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

    if (!fullName || !username || !email || !mobile || !password) {
      res.status(400).render(
        "register",
        registerPayload(req, {
          registerError: "همه فیلدهای ثبت‌نام را کامل کنید.",
          registerValues,
        })
      );
      return;
    }

    if (!USERNAME_PATTERN.test(username)) {
      res.status(400).render(
        "register",
        registerPayload(req, {
          registerError: "نام کاربری باید با حرف انگلیسی شروع شود و ۳ تا ۲۴ کاراکتر باشد.",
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

    const exists = await Member.findOne({ $or: [{ mobile }, { email }, { username }] });
    const customerExists = await DidarCustomer.exists({ username });

    if (exists || customerExists) {
      res.status(409).render(
        "register",
        registerPayload(req, {
          registerError: "این نام کاربری، ایمیل یا موبایل قبلاً ثبت شده است.",
          registerValues,
        })
      );
      return;
    }

    const member = await Member.create({
      fullName,
      username,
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

function clipText(value: string, max: number): string {
  return value.trim().slice(0, max);
}

router.get("/notifications", requireAuth, (_req, res) => {
  res.render("notifications", {
    title: "اعلان‌ها",
    page: "notifications",
  });
});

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
    const q = String(req.query.q || "").trim();
    const [products, requests] = await Promise.all([listCatalog(q), listPurchaseRequests(sessionUser.id)]);

    res.render("purchase-requests", {
      title: "درخواست خرید",
      page: "purchase-requests",
      products,
      requests,
      productQuery: q,
      dealStatusLabel,
      faNumber,
    });
  })
);

router.post(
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

    try {
      await createPurchaseRequest(customer, bodyValue(req, "items"), bodyString(req, "note"));
      req.session.flash = { type: "ok", message: "درخواست خرید ثبت شد و برای تیم فروش ارسال گردید." };
    } catch (err) {
      req.session.flash = {
        type: "error",
        message: getErrorMessage(err, "ثبت درخواست خرید انجام نشد."),
      };
    }

    res.redirect("/purchase-requests");
  })
);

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

      const saved = await updateCustomerAccount(sessionUser.id, { firstName, lastName, email, mobile, workPhone, city, address });
      if (!saved) {
        fail("ذخیره مشخصات انجام نشد.", accountForm);
        return;
      }

      const customer = await DidarCustomer.findById(sessionUser.id).lean();
      if (customer) {
        req.session.user = serializeCustomer(customer);
      }
      req.session.flash = { type: "ok", message: "مشخصات حساب ذخیره شد." };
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
    const [memberCount, activeCount, developerCount, customerCount, productCount] = await Promise.all([
      Member.countDocuments(),
      Member.countDocuments({ isActive: true }),
      Member.countDocuments({ role: ROLES.DEVELOPER }),
      DidarCustomer.countDocuments(),
      DidarProduct.countDocuments(),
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
      didarSearchFilter(pageQuery.q, ["DisplayName", "UserName", "Code", "Id"]),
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
    const record = await DidarUser.findOne({ Id: String(req.params.id || "") }).lean();

    if (!record) {
      res.status(404).json({ ok: false, message: "کاربر پیدا نشد." });
      return;
    }

    const view = toDidarView(record);
    res.json({
      ok: true,
      title: String(view.DisplayName || view.UserName || "کاربر دیدار"),
      fields: detailFields(view),
      profile: didarProfile(view),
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
  "/developer/members/sync",
  requireDeveloper,
  asyncHandler(async (req, res) => {
    try {
      const result = await syncDidarUsers();
      req.session.flash = {
        type: "ok",
        message: `${Number(result.count).toLocaleString("fa-IR")} کاربر از دیدار سینک شد.`,
      };
    } catch (err) {
      req.session.flash = {
        type: "error",
        message: getErrorMessage(err, "سینک کاربران با دیدار انجام نشد."),
      };
    }

    res.redirect("/developer/members");
  })
);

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

    const view = toDidarView(record);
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

router.post(
  "/developer/companies/sync",
  requireDeveloper,
  asyncHandler(async (req, res) => {
    try {
      const result = await syncDidarCompanies();
      req.session.flash = {
        type: "ok",
        message: `${Number(result.count).toLocaleString("fa-IR")} مورد از دیدار سینک شد.`,
      };
    } catch (err) {
      req.session.flash = {
        type: "error",
        message: getErrorMessage(err, "سینک شرکت‌ها با دیدار انجام نشد."),
      };
    }

    res.redirect("/developer/companies");
  })
);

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
    const view = toDidarView(record);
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
    res.json({ ok: true, ...getCustomerSyncProgress() });
  }
);

router.post(
  "/developer/customers/sync",
  requireDeveloper,
  asyncHandler(async (req, res) => {
    const wantsJson = String(req.headers.accept || "").includes("application/json");

    if (wantsJson) {
      const progress = startCustomerSync();
      res.json({ ok: true, ...progress });
      return;
    }

    req.setTimeout(30 * 60 * 1000);
    res.setTimeout(30 * 60 * 1000);

    try {
      const result = await startCustomerSync();
      if (result.running) {
        while (getCustomerSyncProgress().running) {
          await new Promise((resolve) => setTimeout(resolve, 400));
        }
      }
      const done = getCustomerSyncProgress();
      if (done.error) {
        throw new Error(done.error);
      }
      req.session.flash = {
        type: "ok",
        message: done.message || `${Number(result.upserted || done.upserted).toLocaleString("fa-IR")} مشتری از دیدار سینک شد.`,
      };
    } catch (err) {
      req.session.flash = {
        type: "error",
        message: getErrorMessage(err, "سینک مشتریان با دیدار انجام نشد."),
      };
    }

    res.redirect("/developer/customers");
  })
);

router.get(
  "/developer/products/data",
  requireDeveloper,
  asyncHandler(async (req, res) => {
    const pageQuery = parseGridPage(req);
    const { rows, total, page, limit } = await pagedDidarFind(
      DidarProduct,
      didarSearchFilter(pageQuery.q, ["Title", "Code", "Unit", "Description", "CategoryTitle", "ProductCategoryTitle", "Id"]),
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

    const view = toDidarView(record);
    res.json({
      ok: true,
      title: String(view.Title || view.Code || "محصول دیدار"),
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
      DidarProduct.countDocuments(),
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

router.post(
  "/developer/products/sync",
  requireDeveloper,
  asyncHandler(async (req, res) => {
    try {
      const result = await syncDidarProducts();
      req.session.flash = {
        type: "ok",
        message: `${Number(result.count).toLocaleString("fa-IR")} محصول از دیدار سینک شد.`,
      };
    } catch (err) {
      req.session.flash = {
        type: "error",
        message: getErrorMessage(err, "سینک محصولات با دیدار انجام نشد."),
      };
    }

    res.redirect("/developer/products");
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

router.post(
  "/developer/settings/password",
  requireDeveloper,
  asyncHandler(async (req, res) => {
    const currentPassword = bodyString(req, "currentPassword");
    const newPassword = bodyString(req, "newPassword");
    const confirmPassword = bodyString(req, "confirmPassword");

    function fail(message: string): void {
      req.session.flash = { type: "error", message };
      res.redirect("/developer/settings");
    }

    if (newPassword.length < 8) {
      fail("رمز جدید باید حداقل ۸ کاراکتر باشد.");
      return;
    }

    if (newPassword !== confirmPassword) {
      fail("رمز جدید و تکرار آن یکسان نیستند.");
      return;
    }

    const sessionUser = req.session.user;

    if (!sessionUser) {
      res.redirect("/login");
      return;
    }

    const member = await Member.findById(sessionUser.id).select("+password");

    if (!member) {
      req.session.destroy(() => {
        res.redirect("/login");
      });
      return;
    }

    const matches = await comparePassword(currentPassword, member.password);

    if (!matches) {
      fail("رمز فعلی نادرست است.");
      return;
    }

    member.password = newPassword;
    await member.save();

    req.session.flash = { type: "ok", message: "کلمه عبور توسعه‌دهنده ذخیره شد." };
    res.redirect("/developer/settings");
  })
);

router.post(
  "/developer/settings/didar",
  requireDeveloper,
  asyncHandler(async (req, res) => {
    const clear = bodyString(req, "clear") === "1";
    const value = bodyString(req, "didarApiKey").trim();

    if (clear) {
      await setDidarApiKey("");
      req.session.flash = { type: "ok", message: "کلید API دیدار پاک شد." };
      res.redirect("/developer/settings");
      return;
    }

    if (!value) {
      req.session.flash = { type: "ok", message: "کلید API دیدار بدون تغییر ماند." };
      res.redirect("/developer/settings");
      return;
    }

    if (value.length > 256) {
      req.session.flash = { type: "error", message: "کلید API دیدار بیش از حد طولانی است." };
      res.redirect("/developer/settings");
      return;
    }

    await setDidarApiKey(value);
    req.session.flash = { type: "ok", message: "کلید API دیدار ذخیره شد." };
    res.redirect("/developer/settings");
  })
);

router.post(
  "/developer/settings/didar-sync",
  requireDeveloper,
  asyncHandler(async (req, res) => {
    try {
      const result = await syncDidarUsers();
      req.session.flash = {
        type: "ok",
        message: `${Number(result.count).toLocaleString("fa-IR")} کاربر از دیدار سینک شد.`,
      };
      res.redirect("/developer/members");
    } catch (err) {
      req.session.flash = {
        type: "error",
        message: getErrorMessage(err, "سینک با دیدار انجام نشد."),
      };
      res.redirect("/developer/settings");
    }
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
