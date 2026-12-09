import { Router, type Request, type Response } from "express";
import asyncHandler from "../../middleware/asyncHandler";
import { RedirectIfAuthenticated } from "../../middleware/auth";
import { Member, ROLES, SerializeMember } from "../../models/member";
import { DidarCustomer } from "../../models/didar-customer";
import { ComparePassword, NormalizeMobile } from "../../utils/password";
import config from "../../config";
import {
  AttachCaptcha,
  ConsumeCaptcha,
  IsAuthLocked,
  RegisterAuthFailure,
  ClearAuthFailures,
} from "../../utils/captcha";
import {
  FindCustomersForLogin,
  MarkCustomerLogin,
  SerializeCustomer,
  VerifyCustomerPassword,
} from "../../utils/customer-access";
import {
  EnsureExpertAccess,
  ExpertLoginBlockedReason,
  ExpertMissingPassword,
  FindExpertsForLogin,
  MarkExpertLogin,
  SerializeExpert,
  VerifyExpertPassword,
} from "../../utils/expert-access";
import { IsDidarTrue } from "../../utils/didar-view";
import { IsRegistrationEnabled } from "../../utils/settings";
import { BodyString, BodyValue } from "@/helpers/http";
import { LoginIdentifier } from "../helpers/request";
import { LoginPayload, RegisterPayload } from "../helpers/payloads";

/** Registers login, register, logout, and captcha routes. */
export function CreateAuthRoutes(): Router {
  const router = Router();

  router.get("/login", RedirectIfAuthenticated, (req, res) => {
    res.render("login", LoginPayload(req));
  });

  router.get(
    "/register",
    RedirectIfAuthenticated,
    asyncHandler(async (req, res) => {
      if (!(await IsRegistrationEnabled())) {
        req.session.flash = { type: "error", message: "امکان ثبت‌نام در حال حاضر فراهم نیست." };
        res.redirect("/login");
        return;
      }

      res.render("register", RegisterPayload(req));
    })
  );

  router.get("/captcha", (req, res, next) => {
    const image = AttachCaptcha(req);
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
    RedirectIfAuthenticated,
    asyncHandler(async (req, res) => {
      const loginId = LoginIdentifier(BodyValue(req, "email") || BodyValue(req, "username"));
      const password = BodyString(req, "password");
      const captcha = BodyString(req, "captcha");
      const loginValues = { email: loginId };

      if (IsAuthLocked(req)) {
        res.status(429).render(
          "login",
          LoginPayload(req, {
            loginError: "تعداد تلاش‌های ناموفق بیش از حد مجاز است. لطفاً چند دقیقه دیگر دوباره تلاش کنید.",
            loginValues,
          })
        );
        return;
      }

      if (config.loginCaptchaEnabled) {
        const captchaOk = ConsumeCaptcha(req, captcha);

        if (!captchaOk) {
          RegisterAuthFailure(req);
          res.status(400).render(
            "login",
            LoginPayload(req, {
              loginError: "کد امنیتی صحیح نیست یا منقضی شده است. لطفاً دوباره وارد کنید.",
              loginValues,
            })
          );
          return;
        }
      }

      if (!loginId || !password) {
        RegisterAuthFailure(req);
        res.status(400).render(
          "login",
          LoginPayload(req, {
            loginError: "لطفاً ایمیل یا شماره موبایل و رمز عبور خود را وارد کنید.",
            loginValues,
          })
        );
        return;
      }

      const member = await Member.findOne({
        $or: [{ email: loginId }, { username: loginId }, { mobile: loginId }],
      }).select("+password");

      if (member) {
        if (!member.isActive) {
          RegisterAuthFailure(req);
          res.status(401).render(
            "login",
            LoginPayload(req, {
              loginError: "ایمیل، شماره موبایل یا رمز عبور وارد‌شده صحیح نیست.",
              loginValues,
            })
          );
          return;
        }

        const matches = await ComparePassword(password, member.password);

        if (!matches) {
          RegisterAuthFailure(req);
          res.status(401).render(
            "login",
            LoginPayload(req, {
              loginError: "ایمیل، شماره موبایل یا رمز عبور وارد‌شده صحیح نیست.",
              loginValues,
            })
          );
          return;
        }

        ClearAuthFailures(req);
        member.lastLogin = new Date();
        await member.save();

        req.session.user = SerializeMember(member);
        res.redirect("/");
        return;
      }

      const experts = await FindExpertsForLogin(loginId);
      let expert: Record<string, unknown> | null = null;
      for (const candidate of experts) {
        if (!(await VerifyExpertPassword(candidate, password))) {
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
          RegisterAuthFailure(req);
          res.status(403).render(
            "login",
            LoginPayload(req, {
              loginError: "پنل کارشناسان در حال حاضر در دسترس نیست.",
              loginValues,
            })
          );
          return;
        }

        const blocked = ExpertLoginBlockedReason(expert);
        if (blocked) {
          RegisterAuthFailure(req);
          res.status(403).render(
            "login",
            LoginPayload(req, {
              loginError: blocked,
              loginValues,
            })
          );
          return;
        }

        await EnsureExpertAccess(expert);
        ClearAuthFailures(req);
        await MarkExpertLogin(String(expert._id || ""));
        req.session.user = SerializeExpert(expert);
        res.redirect("/expert");
        return;
      }

      const customers = await FindCustomersForLogin(loginId);
      let customer: Record<string, unknown> | null = null;

      for (const candidate of customers) {
        if (!(await VerifyCustomerPassword(candidate, password))) {
          continue;
        }
        if (customer) {
          customer = null;
          break;
        }
        customer = candidate;
      }

      if (customer) {
        if (!IsDidarTrue(customer.CanAccessToPanel)) {
          RegisterAuthFailure(req);
          res.status(403).render(
            "login",
            LoginPayload(req, {
              loginError: "دسترسی شما به پنل هنوز فعال نشده است. لطفاً با کارشناس فروش دامون تماس بگیرید.",
              loginValues,
            })
          );
          return;
        }

        ClearAuthFailures(req);
        await MarkCustomerLogin(String(customer.Id || ""));
        req.session.user = SerializeCustomer(customer);
        res.redirect("/");
        return;
      }

      RegisterAuthFailure(req);
      const needsExpertPassword =
        config.expertPanelEnabled &&
        experts.some(
          (candidate) => !ExpertLoginBlockedReason(candidate) && ExpertMissingPassword(candidate)
        );
      res.status(401).render(
        "login",
        LoginPayload(req, {
          loginError: needsExpertPassword
            ? "رمز ورود پنل کارشناس هنوز ایجاد نشده است. لطفاً از مدیر سامانه بخواهید آن را از بخش کاربران ایجاد کند."
            : "ایمیل، شماره موبایل یا رمز عبور وارد‌شده صحیح نیست.",
          loginValues,
        })
      );
    })
  );

  router.post(
    "/register",
    RedirectIfAuthenticated,
    asyncHandler(async (req, res) => {
      if (!(await IsRegistrationEnabled())) {
        req.session.flash = { type: "error", message: "امکان ثبت‌نام در حال حاضر فراهم نیست." };
        res.redirect("/login");
        return;
      }

      const fullName = BodyString(req, "fullName").trim();
      const email = BodyString(req, "email").trim().toLowerCase();
      const mobile = NormalizeMobile(BodyValue(req, "mobile"));
      const password = BodyString(req, "password");
      const captcha = BodyString(req, "captcha");
      const registerValues = { fullName, email, mobile };

      if (!ConsumeCaptcha(req, captcha)) {
        res.status(400).render(
          "register",
          RegisterPayload(req, {
            registerError: "کد امنیتی صحیح نیست یا منقضی شده است. لطفاً دوباره وارد کنید.",
            registerValues,
          })
        );
        return;
      }

      if (!fullName || !email || !mobile || !password) {
        res.status(400).render(
          "register",
          RegisterPayload(req, {
            registerError: "لطفاً همه فیلدهای فرم ثبت‌نام را تکمیل کنید.",
            registerValues,
          })
        );
        return;
      }

      if (!email.includes("@")) {
        res.status(400).render(
          "register",
          RegisterPayload(req, {
            registerError: "لطفاً یک نشانی ایمیل معتبر وارد کنید.",
            registerValues,
          })
        );
        return;
      }

      if (!/^09\d{9}$/.test(mobile)) {
        res.status(400).render(
          "register",
          RegisterPayload(req, {
            registerError: "شماره موبایل باید ۱۱ رقم باشد و با ۰۹ آغاز شود.",
            registerValues,
          })
        );
        return;
      }

      if (password.length < 8) {
        res.status(400).render(
          "register",
          RegisterPayload(req, {
            registerError: "رمز عبور باید دست‌کم ۸ کاراکتر داشته باشد.",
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
          RegisterPayload(req, {
            registerError: "این ایمیل یا شماره موبایل قبلاً ثبت شده است.",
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

      req.session.user = SerializeMember(member);
      res.redirect("/");
    })
  );

  router.get("/logout", (req, res) => {
    req.session.destroy(() => {
      res.clearCookie("damoon.customer.sid");
      res.redirect("/login");
    });
  });

  return router;
}
