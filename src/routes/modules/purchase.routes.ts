import { Router } from "express";
import mongoose from "mongoose";
import asyncHandler from "../../middleware/asyncHandler";
import { RequireCustomer } from "../../middleware/auth";
import { WantsJson, BodyString, BodyValue } from "@/helpers/http";
import { ToEnglishDigits } from "../../utils/password";
import { AttachCaptcha, ConsumeCaptcha } from "../../utils/captcha";
import { CustomerMessage, GetErrorStatus, HttpError } from "../../utils/http-error";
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
import { AttachRequestProformas } from "../../utils/customer-insights";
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

  router.get("/purchase-requests", RequireCustomer, (_req, res) => {
    res.redirect("/requests");
  });

  router.all("/checkout", (_req, res) => {
    res.redirect(303, "/requests/new");
  });

  router.get(
    "/purchase-requests/history",
    RequireCustomer,
    asyncHandler(async (req, res) => {
      const sessionUser = req.session.user;
      if (!sessionUser) {
        res.status(401).json({ ok: false, message: "لطفاً وارد حساب کاربری خود شوید." });
        return;
      }

      const customer = await LoadPanelCustomer(sessionUser.id);
      if (!customer) {
        res.status(401).json({ ok: false, message: "لطفاً وارد حساب کاربری خود شوید." });
        return;
      }

      const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
      const history = await ListPurchaseHistoryPageForCustomer(sessionUser.id, String(customer.Id || ""), page);
      res.json({ ok: true, ...history, requests: await AttachRequestProformas(history.requests), syncedAt: new Date().toISOString() });
    })
  );

  router.get(
    "/purchase-requests/catalog",
    RequireCustomer,
    asyncHandler(async (req, res) => {
      const q = ToEnglishDigits(String(req.query.q || "")).trim();
      const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
      const cat = String(req.query.cat || "").trim().slice(0, 80);
      const sub = String(req.query.sub || "").trim().slice(0, 80);
      const group = String(req.query.group || "").trim().slice(0, 80);
      const catalog = await ListCatalog(q, page, undefined, true, { cat, sub, group });
      res.json({ ok: true, ...catalog });
    })
  );

  router.post(
    "/purchase-requests/deals/:dealId/review",
    RequireCustomer,
    asyncHandler(async (req, res) => {
      const sessionUser = req.session.user;
      if (!sessionUser) {
        res.status(401).json({ ok: false, message: "لطفاً وارد حساب کاربری خود شوید." });
        return;
      }

      const customer = await LoadPanelCustomer(sessionUser.id);
      if (!customer) {
        res.status(401).json({ ok: false, message: "حساب کاربری شما یافت نشد. لطفاً دوباره وارد شوید." });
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
        res.json({ ok: true, message: "از شما سپاسگزاریم؛ امتیازتان ثبت شد و در اختیار تیم فروش قرار گرفت.", ...result });
      } catch (err) {
        res.status(GetErrorStatus(err)).json({ ok: false, message: CustomerMessage(err, "ثبت امتیاز انجام نشد. لطفاً دوباره تلاش کنید.") });
      }
    })
  );

  router.post(
    "/purchase-requests/:id/review",
    RequireCustomer,
    asyncHandler(async (req, res) => {
      const sessionUser = req.session.user;
      if (!sessionUser) {
        res.status(401).json({ ok: false, message: "لطفاً وارد حساب کاربری خود شوید." });
        return;
      }

      const id = String(req.params.id || "");
      if (!mongoose.isValidObjectId(id)) {
        res.status(400).json({ ok: false, message: "درخواست نامعتبر است." });
        return;
      }

      const customer = await LoadPanelCustomer(sessionUser.id);
      if (!customer) {
        res.status(401).json({ ok: false, message: "حساب کاربری شما یافت نشد. لطفاً دوباره وارد شوید." });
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
        res.json({ ok: true, message: "از شما سپاسگزاریم؛ امتیازتان ثبت شد و در اختیار تیم فروش قرار گرفت.", ...result });
      } catch (err) {
        res.status(GetErrorStatus(err)).json({ ok: false, message: CustomerMessage(err, "ثبت امتیاز انجام نشد. لطفاً دوباره تلاش کنید.") });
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
        throw new HttpError("سفارش مورد نظر یافت نشد.", 404);
      }

      res.render("purchase-request-detail", {
        title: String(request.title || "جزئیات سفارش"),
        page: "requests",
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
        throw new HttpError("درخواست مورد نظر یافت نشد.", 404);
      }

      res.render("purchase-request-detail", {
        title: request.title || "جزئیات درخواست",
        page: "requests",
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
        throw new HttpError("درخواست مورد نظر یافت نشد.", 404);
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
        throw new HttpError("فایل یافت نشد.", 404);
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
        throw new HttpError("درخواست مورد نظر یافت نشد.", 404);
      }

      const attachments = Array.isArray((record as { attachments?: unknown }).attachments)
        ? ((record as { attachments: PurchaseAttachment[] }).attachments)
        : [];
      const file = attachments.find((item) => String(item.id) === String(req.params.fileId || ""));
      if (!file?.storedName) {
        throw new HttpError("فایل یافت نشد.", 404);
      }

      await SendPurchaseAttachment(res, String(record._id), file);
    })
  );

  return router;
}
