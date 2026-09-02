import { Router } from "express";
import mongoose from "mongoose";
import asyncHandler from "../../middleware/asyncHandler";
import { RequireCustomer } from "../../middleware/auth";
import { WantsJson, BodyString, BodyValue } from "@/helpers/http";
import { ToEnglishDigits } from "../../utils/password";
import { AttachCaptcha, ConsumeCaptcha } from "../../utils/captcha";
import { RecordLiveOrder } from "../../utils/live-metrics";
import { CreateNotification } from "../../utils/notifications";
import { GetErrorMessage, GetErrorStatus, HttpError } from "../../utils/http-error";
import {
  LoadPanelCustomer,
  ListCatalog,
  ListPurchaseHistoryPageForCustomer,
  CreatePurchaseRequest,
  GetPurchaseRequest,
  GetPurchaseRequestByDealId,
  GetDealOwnerPicturePath,
  SubmitCustomerPurchaseReview,
  DealStatusLabel,
  DealStatusClass,
  FaNumber,
} from "../../utils/purchase-request";
import { InvoiceKindClass } from "../../utils/didar-invoice";
import { PurchaseRequest } from "../../models/purchase-request";
import { SerializeCustomer } from "../../utils/customer-access";
import {
  DidarNoPictureUrl,
  FetchDidarUserPicture,
} from "../../utils/didar-view";
import type { PurchaseAttachment } from "../../utils/purchase-files";
import { PanelBaseUrl, SendPurchaseAttachment } from "../helpers/request";
import { AcceptPurchaseFiles, FinishPurchase } from "../helpers/respond";

/** Registers all purchase-request and deal-file routes. */
export function CreatePurchaseRoutes(): Router {
  const router = Router();

  router.get(
    "/purchase-requests",
    RequireCustomer,
    asyncHandler(async (req, res) => {
      const sessionUser = req.session.user;
      if (!sessionUser) {
        res.redirect("/login");
        return;
      }

      const customer = await LoadPanelCustomer(sessionUser.id);
      if (!customer) {
        req.session.destroy(() => {
          res.redirect("/login");
        });
        return;
      }

      req.session.user = SerializeCustomer(customer);
      const [catalog, history] = await Promise.all([
        ListCatalog("", 1),
        ListPurchaseHistoryPageForCustomer(sessionUser.id, String(customer.Id || ""), 1),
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
        captchaImage: AttachCaptcha(req),
        DealStatusLabel,
        DealStatusClass,
        FaNumber,
      });
    })
  );

  router.get(
    "/purchase-requests/history",
    RequireCustomer,
    asyncHandler(async (req, res) => {
      const sessionUser = req.session.user;
      if (!sessionUser) {
        res.status(401).json({ ok: false, message: "وارد حساب شوید." });
        return;
      }

      const customer = await LoadPanelCustomer(sessionUser.id);
      if (!customer) {
        res.status(401).json({ ok: false, message: "وارد حساب شوید." });
        return;
      }

      const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
      const history = await ListPurchaseHistoryPageForCustomer(sessionUser.id, String(customer.Id || ""), page);
      res.json({ ok: true, ...history, syncedAt: new Date().toISOString() });
    })
  );

  router.get(
    "/purchase-requests/catalog",
    RequireCustomer,
    asyncHandler(async (req, res) => {
      const q = ToEnglishDigits(String(req.query.q || "")).trim();
      const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
      const catalog = await ListCatalog(q, page);
      res.json({ ok: true, ...catalog });
    })
  );

  router.post(
    "/purchase-requests",
    RequireCustomer,
    AcceptPurchaseFiles,
    asyncHandler(async (req, res) => {
      const sessionUser = req.session.user;
      if (!sessionUser) {
        if (WantsJson(req)) {
          res.status(401).json({ ok: false, message: "وارد حساب شوید." });
          return;
        }
        res.redirect("/login");
        return;
      }

      const customer = await LoadPanelCustomer(sessionUser.id);
      if (!customer) {
        req.session.destroy(() => {
          if (WantsJson(req)) {
            res.status(401).json({ ok: false, message: "وارد حساب شوید." });
            return;
          }
          res.redirect("/login");
        });
        return;
      }

      try {
        const captcha = BodyString(req, "captcha");
        if (!ConsumeCaptcha(req, captcha)) {
          const captchaImage = AttachCaptcha(req);
          if (WantsJson(req)) {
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
        const request = await CreatePurchaseRequest(
          customer,
          BodyValue(req, "items"),
          BodyString(req, "note"),
          uploaded,
          PanelBaseUrl(req)
        );
        RecordLiveOrder();
        const productCount = Array.isArray(request.items) ? request.items.length : 0;
        const fileCount = uploaded.length;
        await CreateNotification({
          title: "درخواست خرید جدید",
          body: `${sessionUser.fullName} یک درخواست خرید ثبت کرد${productCount ? ` (${productCount} محصول)` : ""}${fileCount ? ` و ${fileCount} پیوست` : ""}.`,
          audience: "developers",
          kind: "purchase",
          createdById: sessionUser.id,
          createdByName: sessionUser.fullName,
        }).catch(() => undefined);
        const history = await ListPurchaseHistoryPageForCustomer(sessionUser.id, String(customer.Id || ""), 1);
        FinishPurchase(req, res, true, "درخواست خرید ثبت شد و برای تیم فروش ارسال گردید.", history);
      } catch (err) {
        const captchaImage = AttachCaptcha(req);
        const message = GetErrorMessage(err, "ثبت درخواست خرید انجام نشد.");
        if (WantsJson(req)) {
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
    RequireCustomer,
    asyncHandler(async (req, res) => {
      const sessionUser = req.session.user;
      if (!sessionUser) {
        res.status(401).json({ ok: false, message: "لطفاً وارد شوید." });
        return;
      }

      const customer = await LoadPanelCustomer(sessionUser.id);
      if (!customer) {
        res.status(401).json({ ok: false, message: "حساب کاربری یافت نشد." });
        return;
      }

      const rating = Number(ToEnglishDigits(String(req.body?.rating ?? "")));
      const review = String(req.body?.review ?? "");
      try {
        const result = await SubmitCustomerPurchaseReview(
          sessionUser.id,
          String(customer.Id || ""),
          String(sessionUser.fullName || customer.DisplayName || ""),
          { dealId: String(req.params.dealId || "") },
          rating,
          review
        );
        res.json({ ok: true, message: "امتیاز شما ثبت شد و در دیدار برای تیم فروش نمایش داده می‌شود.", ...result });
      } catch (err) {
        res.status(GetErrorStatus(err)).json({ ok: false, message: GetErrorMessage(err) });
      }
    })
  );

  router.post(
    "/purchase-requests/:id/review",
    RequireCustomer,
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

      const customer = await LoadPanelCustomer(sessionUser.id);
      if (!customer) {
        res.status(401).json({ ok: false, message: "حساب کاربری یافت نشد." });
        return;
      }

      const rating = Number(ToEnglishDigits(String(req.body?.rating ?? "")));
      const review = String(req.body?.review ?? "");
      try {
        const result = await SubmitCustomerPurchaseReview(
          sessionUser.id,
          String(customer.Id || ""),
          String(sessionUser.fullName || customer.DisplayName || ""),
          { requestId: id },
          rating,
          review
        );
        res.json({ ok: true, message: "امتیاز شما ثبت شد و در دیدار برای تیم فروش نمایش داده می‌شود.", ...result });
      } catch (err) {
        res.status(GetErrorStatus(err)).json({ ok: false, message: GetErrorMessage(err) });
      }
    })
  );

  router.get(
    "/purchase-requests/deals/:dealId",
    RequireCustomer,
    asyncHandler(async (req, res) => {
      const sessionUser = req.session.user;
      if (!sessionUser) {
        res.redirect("/login");
        return;
      }

      const customer = await LoadPanelCustomer(sessionUser.id);
      if (!customer) {
        req.session.destroy(() => {
          res.redirect("/login");
        });
        return;
      }

      req.session.user = SerializeCustomer(customer);
      const request = await GetPurchaseRequestByDealId(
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
        DealStatusLabel,
        DealStatusClass,
        InvoiceKindClass,
        FaNumber,
      });
    })
  );

  router.get(
    "/purchase-requests/:id",
    RequireCustomer,
    asyncHandler(async (req, res) => {
      const sessionUser = req.session.user;
      if (!sessionUser) {
        res.redirect("/login");
        return;
      }

      const customer = await LoadPanelCustomer(sessionUser.id);
      if (!customer) {
        req.session.destroy(() => {
          res.redirect("/login");
        });
        return;
      }

      req.session.user = SerializeCustomer(customer);
      const request = await GetPurchaseRequest(String(req.params.id || ""), sessionUser.id);
      if (!request) {
        throw new HttpError("درخواست پیدا نشد.", 404);
      }

      res.render("purchase-request-detail", {
        title: request.title || "جزئیات درخواست",
        page: "purchase-requests",
        request,
        DealStatusLabel,
        DealStatusClass,
        InvoiceKindClass,
        FaNumber,
      });
    })
  );

  router.get(
    "/purchase-requests/:id/expert-photo",
    RequireCustomer,
    asyncHandler(async (req, res) => {
      const sessionUser = req.session.user;
      if (!sessionUser) {
        res.redirect(DidarNoPictureUrl);
        return;
      }

      const path = await GetDealOwnerPicturePath(String(req.params.id || ""), sessionUser.id);
      const picture = path ? await FetchDidarUserPicture(path) : null;
      if (!picture) {
        res.redirect(DidarNoPictureUrl);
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

      await SendPurchaseAttachment(res, String(record._id), file);
    })
  );

  router.get(
    "/purchase-requests/:id/files/:fileId",
    RequireCustomer,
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

      await SendPurchaseAttachment(res, String(record._id), file);
    })
  );

  return router;
}
