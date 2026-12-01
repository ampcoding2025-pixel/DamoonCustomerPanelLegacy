import { Router, type Request, type Response } from "express";
import asyncHandler from "../../middleware/asyncHandler";
import config from "../../config";
import { RequireAuth, RequireCustomer } from "../../middleware/auth";
import { Member, SerializeMember } from "../../models/member";
import { DidarCustomer } from "../../models/didar-customer";
import { DidarUser } from "../../models/didar-user";
import { ComparePassword, NormalizeMobile, ToEnglishDigits } from "../../utils/password";
import { UpdateDidarPersonProfile } from "../../utils/didar";
import { IsDidarTrue } from "../../utils/didar-view";
import {
  ResolvedCustomerAccount,
  SerializeCustomer,
  UpdateCustomerAccount,
  UpdateCustomerPassword,
} from "../../utils/customer-access";
import {
  ExpertHasPanelAccess,
  SerializeExpert,
  UpdateExpertPassword,
} from "../../utils/expert-access";
import { CUSTOMER_ROLE, EXPERT_ROLE } from "../../types/user";
import { CustomerMessage } from "../../utils/http-error";
import { BodyString, BodyValue } from "@/helpers/http";

function ClipText(value: string, max: number): string {
  return value.trim().slice(0, max);
}

function LocalMobile(value: unknown): string {
  const mobile = NormalizeMobile(value).replace(/\D/g, "");
  if (mobile.startsWith("98") && mobile.length >= 12) {
    return `0${mobile.slice(-10)}`;
  }
  if (mobile.length === 10 && mobile.startsWith("9")) {
    return `0${mobile}`;
  }
  return mobile;
}

async function RenderAccount(req: Request, res: Response, extra: Record<string, unknown> = {}): Promise<void> {
  const sessionUser = req.session.user;
  if (!sessionUser) {
    res.redirect("/login");
    return;
  }

  if (sessionUser.role === CUSTOMER_ROLE) {
    const customer = await DidarCustomer.findById(sessionUser.id).lean();
    if (!customer || !IsDidarTrue((customer as Record<string, unknown>).CanAccessToPanel)) {
      req.session.destroy(() => {
        res.redirect("/login");
      });
      return;
    }

    req.session.user = SerializeCustomer(customer);
    res.render("account", {
      title: "تنظیمات حساب",
      page: "account",
      accountKind: "customer",
      accountError: extra.accountError || null,
      accountForm: extra.accountForm || ResolvedCustomerAccount(customer),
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
    if (!expert || !(await ExpertHasPanelAccess(String(expert._id || sessionUser.id)))) {
      req.session.destroy(() => {
        res.redirect("/login");
      });
      return;
    }

    const record = expert as Record<string, unknown>;
    req.session.user = SerializeExpert(expert);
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

  req.session.user = SerializeMember(member);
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

/** Registers customer account and invoice routes. */
export function CreateAccountRoutes(): Router {
  const router = Router();

  router.get("/invoices", RequireCustomer, (_req, res) => {
    res.redirect("/requests?tab=invoices");
  });

  router.get(
    "/account",
    RequireAuth,
    asyncHandler(async (req, res) => {
      await RenderAccount(req, res);
    })
  );

  router.post(
    "/account/profile",
    RequireAuth,
    asyncHandler(async (req, res) => {
      const sessionUser = req.session.user;
      if (!sessionUser) {
        res.redirect("/login");
        return;
      }

      function fail(message: string, accountForm: Record<string, unknown>): void {
        void RenderAccount(req, res, { accountForm, accountError: message });
      }

      if (sessionUser.role === EXPERT_ROLE) {
        req.session.flash = { type: "ok", message: "مشخصات کارشناس از دیدار خوانده می‌شود." };
        res.redirect("/account");
        return;
      }

      if (sessionUser.role === CUSTOMER_ROLE) {
        const firstName = ClipText(BodyString(req, "firstName"), 40);
        const lastName = ClipText(BodyString(req, "lastName"), 40);
        const email = ClipText(BodyString(req, "email").toLowerCase(), 120);
        const mobile = LocalMobile(BodyValue(req, "mobile"));
        const workPhone = ClipText(ToEnglishDigits(BodyString(req, "workPhone")).replace(/[^\d+]/g, ""), 20);
        const city = ClipText(BodyString(req, "city"), 60);
        const address = ClipText(BodyString(req, "address"), 200);
        const invoiceAddress = ClipText(BodyString(req, "invoiceAddress"), 300);
        const deliveryAddress = ClipText(BodyString(req, "deliveryAddress"), 300);
        const receiverName = ClipText(BodyString(req, "receiverName"), 80);
        const receiverMobile = LocalMobile(BodyValue(req, "receiverMobile"));
        const accountForm = {
          firstName,
          lastName,
          email,
          mobile,
          workPhone,
          city,
          address,
          invoiceAddress,
          deliveryAddress,
          receiverName,
          receiverMobile,
          username: sessionUser.username,
          displayName: `${firstName} ${lastName}`.trim(),
        };

        if (!firstName || !lastName) {
          fail("لطفاً نام و نام خانوادگی را وارد کنید.", accountForm);
          return;
        }

        if (email && !email.includes("@")) {
          fail("لطفاً یک نشانی ایمیل معتبر وارد کنید.", accountForm);
          return;
        }

        if (mobile && !/^09\d{9}$/.test(mobile)) {
          fail("شماره موبایل باید ۱۱ رقم باشد و با ۰۹ آغاز شود.", accountForm);
          return;
        }

        if (receiverMobile && !/^09\d{9}$/.test(receiverMobile)) {
          fail("شماره موبایل تحویل‌گیرنده باید ۱۱ رقم باشد و با ۰۹ آغاز شود.", accountForm);
          return;
        }

        const customerDoc = await DidarCustomer.findById(sessionUser.id).lean();
        if (!customerDoc) {
          fail("ذخیره مشخصات انجام نشد. لطفاً دوباره تلاش کنید.", accountForm);
          return;
        }

        const didarId = String((customerDoc as { Id?: unknown }).Id || "").trim();
        if (!didarId) {
          fail("ذخیره مشخصات انجام نشد. لطفاً دوباره تلاش کنید.", accountForm);
          return;
        }

        try {
          await UpdateDidarPersonProfile(didarId, { firstName, lastName, email, mobile, workPhone, city, address }, customerDoc as Record<string, unknown>);
        } catch (err) {
          fail(CustomerMessage(err, "ذخیره مشخصات انجام نشد. لطفاً دوباره تلاش کنید."), accountForm);
          return;
        }

        const saved = await UpdateCustomerAccount(sessionUser.id, {
          firstName,
          lastName,
          email,
          mobile,
          workPhone,
          city,
          address,
          invoiceAddress,
          deliveryAddress,
          receiverName,
          receiverMobile,
        });
        if (!saved) {
          fail("ذخیره مشخصات انجام نشد. لطفاً دوباره تلاش کنید.", accountForm);
          return;
        }

        const customer = await DidarCustomer.findById(sessionUser.id).lean();
        if (customer) {
          req.session.user = SerializeCustomer(customer);
        }
        req.session.flash = { type: "ok", message: "مشخصات حساب شما با موفقیت ذخیره شد." };
        res.redirect("/account");
        return;
      }

      const fullName = ClipText(BodyString(req, "fullName"), 80);
      const email = ClipText(BodyString(req, "email").toLowerCase(), 120);
      const mobile = NormalizeMobile(BodyValue(req, "mobile"));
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
        fail("لطفاً نام، ایمیل و شماره موبایل را تکمیل کنید.", accountForm);
        return;
      }

      if (!email.includes("@")) {
        fail("لطفاً یک نشانی ایمیل معتبر وارد کنید.", accountForm);
        return;
      }

      if (!/^09\d{9}$/.test(mobile)) {
        fail("شماره موبایل باید ۱۱ رقم باشد و با ۰۹ آغاز شود.", accountForm);
        return;
      }

      const taken = await Member.findOne({
        _id: { $ne: sessionUser.id },
        $or: [{ email }, { mobile }],
      });
      if (taken) {
        fail("این ایمیل یا شماره موبایل قبلاً ثبت شده است.", accountForm);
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
      req.session.user = SerializeMember(member);
      req.session.flash = { type: "ok", message: "مشخصات حساب با موفقیت ذخیره شد." };
      res.redirect("/account");
    })
  );

  router.post(
    "/account/password",
    RequireAuth,
    asyncHandler(async (req, res) => {
      const sessionUser = req.session.user;
      if (!sessionUser) {
        res.redirect("/login");
        return;
      }

      const currentPassword = BodyString(req, "currentPassword");
      const newPassword = BodyString(req, "newPassword");
      const confirmPassword = BodyString(req, "confirmPassword");

      function fail(message: string): void {
        req.session.flash = { type: "error", message };
        res.redirect("/account");
      }

      if (!currentPassword || !newPassword || !confirmPassword) {
        fail("لطفاً هر سه فیلد رمز عبور را تکمیل کنید.");
        return;
      }

      if (newPassword.length < 8) {
        fail("رمز عبور جدید باید دست‌کم ۸ کاراکتر داشته باشد.");
        return;
      }

      if (newPassword !== confirmPassword) {
        fail("رمز عبور جدید با تکرار آن مطابقت ندارد.");
        return;
      }

      if (sessionUser.role === CUSTOMER_ROLE) {
        const ok = await UpdateCustomerPassword(sessionUser.id, currentPassword, newPassword);
        if (!ok) {
          fail("رمز عبور فعلی صحیح نیست.");
          return;
        }
        req.session.flash = { type: "ok", message: "رمز عبور با موفقیت تغییر کرد." };
        res.redirect("/account");
        return;
      }

      if (sessionUser.role === EXPERT_ROLE) {
        const ok = await UpdateExpertPassword(sessionUser.id, currentPassword, newPassword);
        if (!ok) {
          fail("رمز عبور فعلی صحیح نیست.");
          return;
        }
        req.session.flash = { type: "ok", message: "رمز عبور با موفقیت تغییر کرد." };
        res.redirect("/account");
        return;
      }

      const member = await Member.findById(sessionUser.id).select("+password");
      if (!member) {
        res.redirect("/login");
        return;
      }

      const matches = await ComparePassword(currentPassword, member.password);
      if (!matches) {
        fail("رمز عبور فعلی صحیح نیست.");
        return;
      }

      member.password = newPassword;
      await member.save();
      req.session.flash = { type: "ok", message: "رمز عبور با موفقیت تغییر کرد." };
      res.redirect("/account");
    })
  );

  return router;
}
