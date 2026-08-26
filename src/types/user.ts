export const CUSTOMER_ROLE = "customer" as const;

export type Role = "member" | "developer" | typeof CUSTOMER_ROLE;

export interface SessionUser {
  id: string;
  fullName: string;
  username: string;
  mobile: string | null;
  email: string | null;
  role: Role;
}

export interface FlashMessage {
  type: "ok" | "error";
  message: string;
}
