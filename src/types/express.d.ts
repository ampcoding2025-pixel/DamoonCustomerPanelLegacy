import type { FlashMessage, SessionUser } from "./user";
import type { NavItem } from "../config/nav";
import type { DebugSectionFlags } from "./debug";

export type {};

declare global {
  namespace Express {
    interface Locals {
      currentUser: SessionUser | null;
      isDeveloper: boolean;
      canSwitchPersona: boolean;
      flash: FlashMessage | null;
      navGroups: Array<{ id: string; label: string; items: NavItem[] }>;
      railItems: NavItem[];
      userInitials: string;
      memberSinceLabel: string;
      catalogCategories: Array<{ id: string; title: string; children: Array<{ id: string; title: string }> }>;
      page: string;
      registrationEnabled: boolean;
      debugModeEnabled: boolean;
      debugSections: DebugSectionFlags;
    }
  }
}

declare module "express-session" {
  interface SessionData {
    user?: SessionUser;
    flash?: FlashMessage;
    /** Customer payment form values + field errors, kept for one redirect after a failed submit. */
    paymentDraft?: { values: Record<string, string>; errors: Record<string, string> };
    /** "Submit a request" description, kept for one redirect after a failed submit. */
    requestDraft?: string;
    captcha?: {
      hash: string;
      expiresAt: number;
    };
    authFails?: number;
    authLockUntil?: number;
    /** Developer session kept while switching demo personas via /dev/as/:role */
    personaOrigin?: SessionUser;
  }
}
