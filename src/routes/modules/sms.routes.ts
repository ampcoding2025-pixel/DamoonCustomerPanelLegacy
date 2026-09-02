import { Router } from "express";
import AsyncHandler from "../../middleware/asyncHandler";
import { RequireDeveloper } from "../../middleware/auth";
import { BodyString } from "@/helpers/http";
import { GetDeveloperSettings, SaveSmsSettings } from "../../utils/settings";
import { FormatSmsPhone, GetGhasedakAccountInfo, IsSmsConfigured, ListSmsLogsPaged, SendSms } from "../../utils/sms";

/** Developer routes for SMS configuration and delivery logs. */
export function CreateSmsRoutes(): Router {
  const router = Router();

  router.get(
    "/developer/sms",
    RequireDeveloper,
    AsyncHandler(async (req, res) => {
      const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
      const [settings, history, configured, account] = await Promise.all([
        GetDeveloperSettings(),
        ListSmsLogsPaged(page),
        IsSmsConfigured(),
        GetGhasedakAccountInfo(),
      ]);

      res.render("sms", {
        title: "پیامک",
        page: "sms",
        settings,
        history,
        configured,
        account,
      });
    })
  );

  router.post(
    "/developer/sms/settings",
    RequireDeveloper,
    AsyncHandler(async (req, res) => {
      const clearKey = BodyString(req, "clearKey") === "1";
      const enabled = BodyString(req, "smsEnabled") === "1";
      const apiKey = BodyString(req, "smsApiKey");
      const senderLine = BodyString(req, "smsSenderLine");

      await SaveSmsSettings({
        enabled,
        provider: "ghasedak",
        apiKey,
        senderLine,
        clearKey,
      });

      req.session.flash = { type: "ok", message: "تنظیمات پیامک ذخیره شد." };
      res.redirect("/developer/sms");
    })
  );

  router.post(
    "/developer/sms/test",
    RequireDeveloper,
    AsyncHandler(async (req, res) => {
      const phone = FormatSmsPhone(BodyString(req, "testPhone"));
      const message = BodyString(req, "testMessage").trim() || "تست پیامک — باشگاه مشتریان دامون";

      const result = await SendSms({
        phone,
        message,
        kind: "test",
      });

      req.session.flash = {
        type: result.ok ? "ok" : "error",
        message: result.ok ? "پیامک تست ارسال شد." : result.error || "ارسال پیامک تست ناموفق بود.",
      };
      res.redirect("/developer/sms");
    })
  );

  return router;
}
