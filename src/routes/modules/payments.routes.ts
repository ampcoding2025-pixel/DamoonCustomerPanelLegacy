import { Router } from "express";
import AsyncHandler from "../../middleware/asyncHandler";
import { RequireDeveloper } from "../../middleware/auth";
import { BodyString } from "@/helpers/http";
import { GetErrorMessage } from "../../utils/http-error";
import { ListPaymentsForReview, ReviewCustomerPayment, type PaymentStatus } from "../../utils/customer-payments";

const FILTERS = ["pending", "verified", "rejected"] as const;

/** Admin review of payments customers report (cheque / bank deposit receipt). */
export function CreatePaymentRoutes(): Router {
  const router = Router();

  router.get(
    "/developer/payments",
    RequireDeveloper,
    AsyncHandler(async (req, res) => {
      const raw = String(req.query.status ?? "pending");
      const status: PaymentStatus | "" = raw === "all" ? "" : FILTERS.find((item) => item === raw) || "pending";
      const q = String(req.query.q || "").trim().slice(0, 60);
      const result = await ListPaymentsForReview(status, Number(req.query.page) || 1, q);

      res.render("payments", {
        title: "پرداخت‌های مشتریان",
        page: "payments",
        status: status || "all",
        q,
        result,
      });
    })
  );

  router.post(
    "/developer/payments/:id/review",
    RequireDeveloper,
    AsyncHandler(async (req, res) => {
      const back = String(BodyString(req, "back") || "/developer/payments");
      try {
        await ReviewCustomerPayment(
          String(req.params.id || ""),
          BodyString(req, "status"),
          BodyString(req, "reviewNote"),
          String(req.session.user?.fullName || req.session.user?.username || "مدیر")
        );
        req.session.flash = { type: "ok", message: "وضعیت پرداخت به‌روز شد و برای مشتری نمایش داده می‌شود." };
      } catch (err) {
        req.session.flash = { type: "error", message: GetErrorMessage(err, "به‌روزرسانی پرداخت انجام نشد.") };
      }
      // Only same-panel redirects, never an arbitrary URL from the form.
      res.redirect(back.startsWith("/developer/payments") ? back : "/developer/payments");
    })
  );

  return router;
}
