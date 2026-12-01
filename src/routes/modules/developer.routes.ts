import { ListCompanyEmployees } from "../../utils/company-employees";
import { Router } from "express";
import asyncHandler from "../../middleware/asyncHandler";
import { RequireDeveloper } from "../../middleware/auth";
import { Member, ROLES } from "../../models/member";
import { DidarUser } from "../../models/didar-user";
import { DidarCompany } from "../../models/didar-company";
import { DidarCustomer } from "../../models/didar-customer";
import { DidarProduct } from "../../models/didar-product";
import { DidarDeal } from "../../models/didar-deal";
import { GetDidarSyncProgress } from "../../utils/didar";
import { IsDebugSectionEnabledSync, IsDebugModeEnabledSync } from "../../utils/debug";
import {
  ToDidarView,
  PickDidarRow,
  GridProjection,
  DetailFields,
  DidarProfile,
  DidarOwnerCard,
  MissingOwnerCard,
  OwnerIdFromRecord,
  DidarUserPictureUrl,
  DidarUserPicPath,
  IsDidarTrue,
  GridColumns,
  UserGridKeys,
  CompanyGridKeys,
  CustomerGridKeys,
  ProductGridKeys,
  DealGridKeys,
  DidarNoPictureUrl,
} from "../../utils/didar-view";
import { HydrateDidarRecord } from "../../utils/didar-resolve";
import { GetDeveloperSettings } from "../../utils/settings";
import {
  EnsureCustomerAccess,
  EnsureCustomerAccessByDidarId,
  ResetCustomerPassword,
  SetCustomerPanelAccess,
} from "../../utils/customer-access";
import {
  EnsureExpertAccess,
  ExpertBaleChatId,
  ExpertContactsFromDoc,
  FindDidarUserByPanelId,
  NormalizeBaleChatId,
  ResetExpertPassword,
  SetExpertBaleChatId,
  SetExpertContacts,
} from "../../utils/expert-access";
import { LoadDealWorkspace, UpdateDealOrder, IssueDealDocument, DocumentKindFrom } from "../../utils/deal-workspace";
import { ParseGridPage, DidarSearchFilter, PagedDidarFind } from "../../utils/didar-grid-query";
import { FaNumber } from "../../utils/purchase-request";
import { PRODUCT_TABLE_FILTER, SyncProductsFromFiles } from "../../utils/product-catalog";
import { InvoiceKindClass } from "../../utils/didar-invoice";
import { GetErrorMessage, HttpError } from "../../utils/http-error";
import { BodyString, BodyValue } from "@/helpers/http";
import { AUTO_SYNC_STEPS, RunAutoSyncStep } from "../helpers/auto-sync";
import { DidarSyncPost } from "../helpers/didar-sync";
import { FinishDealAction } from "../helpers/respond";

/** Registers developer dashboard, Didar grids, and deal workspace routes. */
const COMPANY_HIDDEN_FIELDS = new Set([
  "Owner",
  "OwnerId",
  "OwnerId_Old",
  "FirstName",
  "LastName",
  "Position",
  "CompanyId",
  "HasCompany",
  "CompanyIsCustomer",
  "CompanyIsProspect",
  "NationalCode",
  // Permissions of the API key's user, not facts about the company.
  "CanDelete",
  "CanEdit",
  "IsMine",
  "HasAccess",
  "Feedback",
]);

export function CreateDeveloperRoutes(): Router {
  const router = Router();

  router.get(
    "/developer/live-stats",
    RequireDeveloper,
    asyncHandler(async (_req, res) => {
      if (!IsDebugModeEnabledSync() || !IsDebugSectionEnabledSync("developer")) {
        res.status(403).json({ ok: false, message: "حالت Live داشبورد غیرفعال است." });
        return;
      }

      const [memberCount, activeCount, developerCount, customerCount, productCount, dealCount] = await Promise.all([
        Member.countDocuments(),
        Member.countDocuments({ isActive: true }),
        Member.countDocuments({ role: ROLES.DEVELOPER }),
        DidarCustomer.countDocuments(),
        DidarProduct.countDocuments({ source: "didar" }),
        DidarDeal.countDocuments(),
      ]);

      res.json({
        ok: true,
        stats: {
          members: memberCount,
          active: activeCount,
          developers: developerCount,
          customers: customerCount,
          products: productCount,
          deals: dealCount,
        },
      });
    })
  );

  router.get(
    "/developer",
    RequireDeveloper,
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
        developerLiveEnabled: Boolean(res.locals.debugModeEnabled && res.locals.debugSections.developer),
        autoSyncSteps: AUTO_SYNC_STEPS,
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

  router.post(
    "/developer/sync/auto",
    RequireDeveloper,
    asyncHandler(async (req, res) => {
      const step = String(BodyValue(req, "step") || AUTO_SYNC_STEPS[0].id);
      const from = Math.max(0, Math.floor(Number(BodyValue(req, "from")) || 0));
      const upserted = Math.max(0, Math.floor(Number(BodyValue(req, "upserted")) || 0));
      const result = await RunAutoSyncStep(step, from, upserted);
      res.status(result.ok ? 200 : 502).json({
        ...result,
        steps: AUTO_SYNC_STEPS,
      });
    })
  );

  router.get(
    "/developer/members/photo",
    RequireDeveloper,
    asyncHandler(async (req, res) => {
      const path = DidarUserPicPath(req.query.u);
      if (!path) {
        res.redirect(DidarNoPictureUrl);
        return;
      }

      try {
        const upstream = await fetch(`https://app.didar.me${path}`, {
          headers: { Accept: "image/*" },
          signal: AbortSignal.timeout(15000),
        });
        if (!upstream.ok) {
          res.redirect(DidarNoPictureUrl);
          return;
        }

        const contentType = upstream.headers.get("content-type") || "image/jpeg";
        if (!contentType.startsWith("image/")) {
          res.redirect(DidarNoPictureUrl);
          return;
        }

        const buffer = Buffer.from(await upstream.arrayBuffer());
        res.setHeader("Content-Type", contentType);
        res.setHeader("Cache-Control", "private, max-age=3600");
        res.send(buffer);
      } catch {
        res.redirect(DidarNoPictureUrl);
      }
    })
  );

  router.get(
    "/developer/members/data",
    RequireDeveloper,
    asyncHandler(async (req, res) => {
      const pageQuery = ParseGridPage(req);
      const { rows, total, page, limit } = await PagedDidarFind(
        DidarUser,
        DidarSearchFilter(pageQuery.q, ["DisplayName", "UserName", "Code", "Email", "Id"]),
        { ...GridProjection(UserGridKeys), IsOwner: 1, HasPicture: 1, PictureUrl: 1 },
        { DisplayName: 1, UserName: 1, Id: 1 },
        pageQuery
      );

      res.json({
        ok: true,
        total,
        page,
        limit,
        rows: rows.map((item) => {
          const view = ToDidarView(item);
          return {
            ...PickDidarRow(view, UserGridKeys),
            pictureUrl: DidarUserPictureUrl(view),
            IsOwner: IsDidarTrue(view.IsOwner),
          };
        }),
      });
    })
  );

  router.get(
    "/developer/members/data/:id",
    RequireDeveloper,
    asyncHandler(async (req, res) => {
      const record = await FindDidarUserByPanelId(String(req.params.id || ""));

      if (!record) {
        res.status(404).json({ ok: false, message: "کاربر یافت نشد." });
        return;
      }

      const lean = record.toObject();
      const view = await HydrateDidarRecord(ToDidarView(lean));
      const access = await EnsureExpertAccess(lean);
      res.json({
        ok: true,
        title: String(view.DisplayName || view.UserName || "کاربر دیدار"),
        fields: DetailFields(view).filter(
          (field) => !["password", "passwordHash", "lastPanelLogin", "baleChatId", "telegram", "whatsapp", "rubika"].includes(field.key)
        ),
        profile: DidarProfile(view),
        expertAccess: access,
        baleChatId: ExpertBaleChatId(lean),
        contacts: ExpertContactsFromDoc(lean),
      });
    })
  );

  router.post(
    "/developer/members/data/:id/bale",
    RequireDeveloper,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id || "");
      const record = await FindDidarUserByPanelId(id);
      if (!record) {
        res.status(404).json({ ok: false, message: "کاربر یافت نشد." });
        return;
      }

      if (!req.body || typeof req.body !== "object" || !("baleChatId" in req.body)) {
        res.status(400).json({ ok: false, message: "مقدار شناسه بله ارسال نشد." });
        return;
      }

      const raw = NormalizeBaleChatId(BodyString(req, "baleChatId"));
      if (raw && !/^-?\d+$/.test(raw) && !/^@[A-Za-z0-9_]{3,32}$/.test(raw)) {
        res.status(400).json({
          ok: false,
          message: "شناسه بله باید عددی (chat_id) یا نام کاربری کانال با @ باشد.",
        });
        return;
      }

      const saved = await SetExpertContacts(id, { baleChatId: raw });
      const baleChatId = saved.bale;
      res.json({
        ok: true,
        baleChatId,
        contacts: saved,
        message: baleChatId ? "شناسه بله ذخیره شد." : "شناسه بله پاک شد.",
      });
    })
  );

  router.post(
    "/developer/members/data/:id/contacts",
    RequireDeveloper,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id || "");
      const record = await FindDidarUserByPanelId(id);
      if (!record) {
        res.status(404).json({ ok: false, message: "کاربر یافت نشد." });
        return;
      }
      try {
        const contacts = await SetExpertContacts(id, {
          telegram: BodyString(req, "telegram"),
          whatsapp: BodyString(req, "whatsapp"),
          rubika: BodyString(req, "rubika"),
          baleChatId: BodyString(req, "baleChatId"),
        });
        res.json({ ok: true, contacts, baleChatId: contacts.bale, message: "راه‌های ارتباط کارشناس ذخیره شد." });
      } catch (err) {
        res.status(400).json({ ok: false, message: err instanceof Error ? err.message : "ذخیره راه‌های ارتباط انجام نشد." });
      }
    })
  );

  router.get(
    "/developer/members",
    RequireDeveloper,
    asyncHandler(async (_req, res) => {
      const [members, settings, totalUsers, activeCount] = await Promise.all([
        Member.find().sort({ createdAt: -1 }).lean(),
        GetDeveloperSettings(),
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
          columns: GridColumns(UserGridKeys),
          emptyText: "هنوز کاربری همگام‌سازی نشده",
          actionLabel: "ویرایش",
          entityLabel: "کاربر",
        },
      });
    })
  );

  router.post(
    "/developer/members/data/:id/access",
    RequireDeveloper,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id || "");
      const reset = Boolean(BodyValue(req, "resetPassword"));
      const record = await DidarUser.findOne({ Id: id }).lean();
      if (!record) {
        res.status(404).json({ ok: false, message: "کاربر یافت نشد." });
        return;
      }
      const access = reset ? await ResetExpertPassword(id) : await EnsureExpertAccess(record);

      if (!access) {
        res.status(404).json({ ok: false, message: "کاربر یافت نشد." });
        return;
      }

      res.json({ ok: true, expertAccess: access });
    })
  );

  router.get(
    "/developer/members/sync/status",
    RequireDeveloper,
    (_req, res) => {
      res.json({ ok: true, ...GetDidarSyncProgress("users") });
    }
  );

  router.post("/developer/members/sync", RequireDeveloper, DidarSyncPost("users", "/developer/members", "همگام‌سازی کاربران با دیدار انجام نشد."));

  router.get(
    "/developer/companies/data",
    RequireDeveloper,
    asyncHandler(async (req, res) => {
      const pageQuery = ParseGridPage(req);
      const { rows, total, page, limit } = await PagedDidarFind(
        DidarCompany,
        DidarSearchFilter(pageQuery.q, [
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
        GridProjection(CompanyGridKeys),
        { CompanyName: 1, DisplayName: 1, Id: 1 },
        pageQuery
      );

      res.json({
        ok: true,
        total,
        page,
        limit,
        rows: rows.map((item) => PickDidarRow(ToDidarView(item), CompanyGridKeys)),
      });
    })
  );

  router.get(
    "/developer/companies/data/:id",
    RequireDeveloper,
    asyncHandler(async (req, res) => {
      const record = await DidarCompany.findOne({ Id: String(req.params.id || "") }).lean();

      if (!record) {
        res.status(404).json({ ok: false, message: "شرکت یافت نشد." });
        return;
      }

      const view = await HydrateDidarRecord(ToDidarView(record));
      const ownerId = OwnerIdFromRecord(view);
      const [ownerDoc, employees] = await Promise.all([
        ownerId ? DidarUser.findOne({ $or: [{ Id: ownerId }, { UserId: ownerId }] }).lean() : null,
        ListCompanyEmployees(String(record.Id || "")),
      ]);
      res.json({
        ok: true,
        title: String(view.CompanyName || view.DisplayName || "شرکت دیدار"),
        // Owner is shown as a card with live status; person-only fields mean nothing on a company.
        fields: DetailFields(view).filter((field) => !COMPANY_HIDDEN_FIELDS.has(field.key)),
        profile: DidarProfile(view),
        owner: ownerDoc ? DidarOwnerCard(ToDidarView(ownerDoc)) : ownerId ? MissingOwnerCard(ownerId) : null,
        employees,
      });
    })
  );

  router.get(
    "/developer/companies",
    RequireDeveloper,
    asyncHandler(async (_req, res) => {
      const [total, settings] = await Promise.all([
        DidarCompany.countDocuments(),
        GetDeveloperSettings(),
      ]);

      res.render("companies", {
        title: "شرکت‌ها",
        page: "companies",
        settings,
        total,
        gridConfig: {
          rowsUrl: "/developer/companies/data",
          detailUrl: "/developer/companies/data/",
          columns: GridColumns(CompanyGridKeys),
          emptyText: "هنوز شرکتی همگام‌سازی نشده",
          actionLabel: "جزئیات",
          entityLabel: "شرکت",
        },
      });
    })
  );

  router.get(
    "/developer/companies/sync/status",
    RequireDeveloper,
    (_req, res) => {
      res.json({ ok: true, ...GetDidarSyncProgress("companies") });
    }
  );

  router.post("/developer/companies/sync", RequireDeveloper, DidarSyncPost("companies", "/developer/companies", "همگام‌سازی شرکت‌ها با دیدار انجام نشد."));

  router.get(
    "/developer/customers/data",
    RequireDeveloper,
    asyncHandler(async (req, res) => {
      const pageQuery = ParseGridPage(req);
      const { rows, total, page, limit } = await PagedDidarFind(
        DidarCustomer,
        DidarSearchFilter(pageQuery.q, [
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
        GridProjection(CustomerGridKeys),
        { DisplayName: 1, LastName: 1, Id: 1 },
        pageQuery
      );

      res.json({
        ok: true,
        total,
        page,
        limit,
        rows: rows.map((item) => PickDidarRow(ToDidarView(item), CustomerGridKeys)),
      });
    })
  );

  router.get(
    "/developer/customers/data/:id",
    RequireDeveloper,
    asyncHandler(async (req, res) => {
      const record = await DidarCustomer.findOne({ Id: String(req.params.id || "") }).lean();

      if (!record) {
        res.status(404).json({ ok: false, message: "مشتری یافت نشد." });
        return;
      }

      const access = await EnsureCustomerAccess(record);
      const view = await HydrateDidarRecord(ToDidarView(record));
      const ownerId = OwnerIdFromRecord(view);
      const ownerDoc = ownerId
        ? await DidarUser.findOne({ $or: [{ Id: ownerId }, { UserId: ownerId }] }).lean()
        : null;

      res.json({
        ok: true,
        title: String(view.DisplayName || `${view.FirstName || ""} ${view.LastName || ""}`.trim() || "مشتری دیدار"),
        fields: DetailFields(view).filter((field) => !["Owner", "OwnerId", "OwnerId_Old"].includes(field.key)),
        profile: DidarProfile(view),
        owner: ownerDoc ? DidarOwnerCard(ToDidarView(ownerDoc)) : ownerId ? MissingOwnerCard(ownerId) : null,
        access,
      });
    })
  );

  router.post(
    "/developer/customers/data/:id/access",
    RequireDeveloper,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id || "");
      const reset = Boolean(BodyValue(req, "resetPassword"));
      const access = reset
        ? await ResetCustomerPassword(id)
        : Object.prototype.hasOwnProperty.call(req.body || {}, "CanAccessToPanel")
          ? await SetCustomerPanelAccess(id, IsDidarTrue(BodyValue(req, "CanAccessToPanel")))
          : await EnsureCustomerAccessByDidarId(id);

      if (!access) {
        res.status(404).json({ ok: false, message: "مشتری یافت نشد." });
        return;
      }

      res.json({ ok: true, access });
    })
  );

  router.get(
    "/developer/customers",
    RequireDeveloper,
    asyncHandler(async (_req, res) => {
      const [total, settings] = await Promise.all([
        DidarCustomer.countDocuments(),
        GetDeveloperSettings(),
      ]);

      res.render("customers", {
        title: "مشتریان",
        page: "customers",
        settings,
        total,
        gridConfig: {
          rowsUrl: "/developer/customers/data",
          detailUrl: "/developer/customers/data/",
          columns: GridColumns(CustomerGridKeys),
          emptyText: "هنوز مشتری‌ای همگام‌سازی نشده",
          actionLabel: "جزئیات",
          entityLabel: "مشتری",
        },
      });
    })
  );

  router.get(
    "/developer/customers/sync/status",
    RequireDeveloper,
    (_req, res) => {
      res.json({ ok: true, ...GetDidarSyncProgress("customers") });
    }
  );

  router.post("/developer/customers/sync", RequireDeveloper, DidarSyncPost("customers", "/developer/customers", "همگام‌سازی مشتریان با دیدار انجام نشد."));

  router.get(
    "/developer/products/data",
    RequireDeveloper,
    asyncHandler(async (req, res) => {
      const pageQuery = ParseGridPage(req);
      const { rows, total, page, limit } = await PagedDidarFind(
        DidarProduct,
        {
          ...PRODUCT_TABLE_FILTER,
          ...DidarSearchFilter(pageQuery.q, ["Title", "Code", "ItemTitle", "ItemCode", "Unit", "Description", "CategoryTitle", "SubcategoryTitle", "ProductCategoryTitle", "Id"]),
        },
        GridProjection(ProductGridKeys),
        { Title: 1, Code: 1, Id: 1 },
        pageQuery
      );

      res.json({
        ok: true,
        total,
        page,
        limit,
        rows: rows.map((item) => PickDidarRow(ToDidarView(item), ProductGridKeys)),
      });
    })
  );

  router.get(
    "/developer/products/data/:id",
    RequireDeveloper,
    asyncHandler(async (req, res) => {
      const record = await DidarProduct.findOne({ Id: String(req.params.id || "") }).lean();

      if (!record) {
        res.status(404).json({ ok: false, message: "محصول یافت نشد." });
        return;
      }

      const view = await HydrateDidarRecord(ToDidarView(record));
      res.json({
        ok: true,
        title: String(view.Title || view.ItemTitle || view.Code || view.ItemCode || "محصول دیدار"),
        fields: DetailFields(view),
        profile: DidarProfile(view),
      });
    })
  );

  router.get(
    "/developer/products",
    RequireDeveloper,
    asyncHandler(async (_req, res) => {
      const [total, settings] = await Promise.all([
        DidarProduct.countDocuments(PRODUCT_TABLE_FILTER),
        GetDeveloperSettings(),
      ]);

      res.render("products", {
        title: "محصولات",
        page: "products",
        settings,
        total,
        gridConfig: {
          rowsUrl: "/developer/products/data",
          detailUrl: "/developer/products/data/",
          columns: GridColumns(ProductGridKeys),
          emptyText: "هنوز محصولی همگام‌سازی نشده",
          actionLabel: "جزئیات",
          entityLabel: "محصول",
        },
      });
    })
  );

  router.get(
    "/developer/products/sync/status",
    RequireDeveloper,
    (_req, res) => {
      res.json({ ok: true, ...GetDidarSyncProgress("products") });
    }
  );

  router.post("/developer/products/sync", RequireDeveloper, DidarSyncPost("products", "/developer/products", "همگام‌سازی محصولات با دیدار انجام نشد."));

  router.post(
    "/developer/products/sync-files",
    RequireDeveloper,
    asyncHandler(async (req, res) => {
      try {
        const { upserted, removed } = await SyncProductsFromFiles();
        req.session.flash = {
          type: upserted ? "ok" : "error",
          message: upserted
            ? `${upserted.toLocaleString("fa-IR")} محصول از فایل‌های پوشه products در جدول محصولات ثبت شد${removed ? ` و ${removed.toLocaleString("fa-IR")} محصول حذف‌شده از فایل‌ها پاک شد` : ""}.`
            : "در پوشه products محصولی یافت نشد.",
        };
      } catch (err) {
        req.session.flash = { type: "error", message: GetErrorMessage(err, "همگام‌سازی محصولات از فایل‌ها انجام نشد.") };
      }
      res.redirect("/developer/products");
    })
  );

  router.get(
    "/developer/deals/data",
    RequireDeveloper,
    asyncHandler(async (req, res) => {
      const pageQuery = ParseGridPage(req);
      const { rows, total, page, limit } = await PagedDidarFind(
        DidarDeal,
        DidarSearchFilter(pageQuery.q, ["Title", "Code", "PersonName", "CompanyName", "OwnerName", "Description", "Id"]),
        GridProjection(DealGridKeys),
        { RegisterTime: -1, Id: 1 },
        pageQuery
      );

      res.json({
        ok: true,
        total,
        page,
        limit,
        rows: rows.map((item) => PickDidarRow(ToDidarView(item), DealGridKeys)),
      });
    })
  );

  router.get(
    "/developer/deals/data/:id",
    RequireDeveloper,
    asyncHandler(async (req, res) => {
      const record = await DidarDeal.findOne({ Id: String(req.params.id || "") }).lean();

      if (!record) {
        res.status(404).json({ ok: false, message: "معامله یافت نشد." });
        return;
      }

      const view = await HydrateDidarRecord(ToDidarView(record));
      res.json({
        ok: true,
        title: String(view.Title || view.Code || "معامله دیدار"),
        fields: DetailFields(view),
        profile: DidarProfile(view),
      });
    })
  );

  router.get(
    "/developer/deals",
    RequireDeveloper,
    asyncHandler(async (_req, res) => {
      const [total, settings] = await Promise.all([DidarDeal.countDocuments(), GetDeveloperSettings()]);

      res.render("deals", {
        title: "معاملات",
        page: "deals",
        settings,
        total,
        gridConfig: {
          rowsUrl: "/developer/deals/data",
          detailUrl: "/developer/deals/data/",
          manageUrl: "/developer/deal/",
          columns: GridColumns(DealGridKeys),
          emptyText: "هنوز معامله‌ای همگام‌سازی نشده",
          actionLabel: "مدیریت",
          entityLabel: "معامله",
        },
      });
    })
  );

  router.get(
    "/developer/deals/sync/status",
    RequireDeveloper,
    (_req, res) => {
      res.json({ ok: true, ...GetDidarSyncProgress("deals") });
    }
  );

  router.post("/developer/deals/sync", RequireDeveloper, DidarSyncPost("deals", "/developer/deals", "همگام‌سازی معاملات با دیدار انجام نشد."));

  router.get(
    "/developer/deal/:id",
    RequireDeveloper,
    asyncHandler(async (req, res) => {
      const deal = await LoadDealWorkspace(String(req.params.id || ""));
      if (!deal) {
        throw new HttpError("معامله یافت نشد.", 404);
      }

      res.render("expert-deal", {
        title: (deal.didar && deal.didar.title) || "جزئیات معامله",
        page: "deals",
        deal,
        InvoiceKindClass,
        FaNumber,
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
    RequireDeveloper,
    asyncHandler(async (req, res) => {
      const redirectTo = `/developer/deal/${encodeURIComponent(String(req.params.id || ""))}`;
      try {
        const deal = await LoadDealWorkspace(String(req.params.id || ""));
        if (!deal) {
          throw new HttpError("معامله یافت نشد.", 404);
        }
        await UpdateDealOrder(deal.id, BodyValue(req, "items"));
        FinishDealAction(req, res, true, "اقلام سفارش در دیدار به‌روز شد.", redirectTo);
      } catch (err) {
        FinishDealAction(req, res, false, GetErrorMessage(err, "ویرایش سفارش انجام نشد."), redirectTo);
      }
    })
  );

  router.post(
    "/developer/deal/:id/invoices",
    RequireDeveloper,
    asyncHandler(async (req, res) => {
      const redirectTo = `/developer/deal/${encodeURIComponent(String(req.params.id || ""))}`;
      try {
        const deal = await LoadDealWorkspace(String(req.params.id || ""));
        if (!deal) {
          throw new HttpError("معامله یافت نشد.", 404);
        }
        const kind = DocumentKindFrom(BodyValue(req, "kind"));
        await IssueDealDocument(deal.id, kind, {}, {
          expireDays: Number(BodyValue(req, "expireDays")),
          note: BodyString(req, "note"),
          items: BodyValue(req, "items"),
        });
        FinishDealAction(req, res, true, kind === "invoice" ? "فاکتور در دیدار صادر شد." : "پیش‌فاکتور در دیدار صادر شد.", redirectTo);
      } catch (err) {
        FinishDealAction(req, res, false, GetErrorMessage(err, "صدور سند انجام نشد."), redirectTo);
      }
    })
  );

  return router;
}
