import { DidarCustomer } from "../models/didar-customer";
import type { CompanyEmployee } from "@/types/didar";
import { IsUsableDidarId } from "./didar";

const MAX_EMPLOYEES = 200;

/**
 * Employees of a Didar company that also exist in our customers collection.
 * Didar has no "persons of a company" endpoint; each person carries `CompanyId`
 * (contact/PersonSearch), which the customer sync stores — so the link is that field.
 */
export async function ListCompanyEmployees(companyId: string): Promise<CompanyEmployee[]> {
  const id = IsUsableDidarId(companyId);
  if (!id) {
    return [];
  }

  const rows = await DidarCustomer.find({ CompanyId: { $in: [...new Set([id, id.toLowerCase(), id.toUpperCase()])] } })
    .select("Id DisplayName FirstName LastName Position MobilePhone WorkPhone CanAccessToPanel username IsDeleted")
    .limit(MAX_EMPLOYEES)
    .lean();

  return rows
    .map((row) => {
      const record = row as Record<string, unknown>;
      const name = String(record.DisplayName || `${record.FirstName || ""} ${record.LastName || ""}`).trim();
      return {
        id: String(record.Id || ""),
        name: name || "بدون نام",
        position: String(record.Position || "").trim(),
        phone: String(record.MobilePhone || record.WorkPhone || "").trim(),
        panelAccess: record.CanAccessToPanel === true,
        hasLogin: Boolean(String(record.username || "").trim()),
        deleted: record.IsDeleted === true,
      };
    })
    .filter((item) => item.id)
    .sort((a, b) => Number(b.panelAccess) - Number(a.panelAccess) || a.name.localeCompare(b.name, "fa"));
}
