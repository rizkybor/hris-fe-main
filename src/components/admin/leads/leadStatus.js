import { t } from "@/i18n";

export const LEAD_STATUSES = ["new", "contacted", "interested", "not_interested", "deal"];

const TONES = { new: "neutral", contacted: "info", interested: "warn", not_interested: "bad", deal: "ok" };

export const leadStatusOptions = () => LEAD_STATUSES.map((value) => ({ value, label: t(`leads.status.${value}`), tone: TONES[value] }));

export const leadStatusTone = (status) => TONES[status] || "neutral";

/** wa.me link for an Indonesian mobile number (the API already normalises it). */
export const whatsappUrl = (lead) => (lead?.whatsapp_number ? `https://wa.me/${lead.whatsapp_number}` : "");
