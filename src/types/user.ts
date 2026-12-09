export const CUSTOMER_ROLE = "customer" as const;
export const EXPERT_ROLE = "expert" as const;

export type Role = "member" | "developer" | typeof CUSTOMER_ROLE | typeof EXPERT_ROLE;

export interface SessionUser {
  id: string;
  fullName: string;
  username: string;
  mobile: string | null;
  email: string | null;
  role: Role;
  joinedAt?: string | null;
}

export interface FlashMessage {
  type: "ok" | "error";
  message: string;
  clearCart?: boolean;
}
