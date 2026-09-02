import type { Request } from "express";
import { AttachCaptcha } from "../../utils/captcha";

/** View-model payload for the login page. */
export function LoginPayload(req: Request, extra: Record<string, unknown> = {}) {
  return {
    title: "ورود",
    page: "login",
    loginError: null as string | null,
    loginValues: { email: "" },
    captchaImage: AttachCaptcha(req),
    ...extra,
  };
}

/** View-model payload for the register page. */
export function RegisterPayload(req: Request, extra: Record<string, unknown> = {}) {
  return {
    title: "ثبت‌نام",
    page: "register",
    registerError: null as string | null,
    registerValues: { fullName: "", email: "", mobile: "" },
    captchaImage: AttachCaptcha(req),
    ...extra,
  };
}
