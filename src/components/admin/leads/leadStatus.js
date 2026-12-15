import { t } from "@/i18n";

export const LEAD_STATUSES = ["new", "contacted", "interested", "not_interested", "deal"];

const TONES = { new: "neutral", contacted: "info", interested: "warn", not_interested: "bad", deal: "ok" };

export const leadStatusOptions = () => LEAD_STATUSES.map((value) => ({ value, label: t(`leads.status.${value}`), tone: TONES[value] }));

export const leadStatusTone = (status) => TONES[status] || "neutral";

/**
 * Website badge: "No website", "Only Tokopedia" (marketplace shop, counts as
 * no website) or the platform name for social/link pages ("Instagram").
 */
export const websiteBadge = (lead) => {
  const platform = lead?.website_platform;
  if (!lead?.has_website) {
    return platform ? { tone: "warn", label: t("leads.list.onlyPlatform", { platform: platform.label }) } : { tone: "warn", label: t("leads.list.noWebsite") };
  }
  return platform ? { tone: "outline", label: platform.label } : null;
};

/** mailto link with a short Indonesian greeting as subject. */
export const mailtoUrl = (lead) => (lead?.email ? `mailto:${lead.email}?subject=${encodeURIComponent(`Penawaran untuk ${lead.name}`)}` : "");

/** wa.me link for an Indonesian mobile number (the API already normalises it). */
export const whatsappUrl = (lead) => (lead?.whatsapp_number ? `https://wa.me/${lead.whatsapp_number}` : "");
