import { t } from "@/i18n";
import { useLeadStore } from "@/stores/lead";
import { useAuthStore } from "@/stores/auth";
import { firstName } from "@/utils/personName";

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

/** "Selamat pagi/siang/sore/malam" for the sender's current time. */
export const greeting = (date = new Date()) => {
  const hour = date.getHours();
  if (hour < 11) return "Selamat pagi";
  if (hour < 15) return "Selamat siang";
  if (hour < 18) return "Selamat sore";
  return "Selamat malam";
};

/** How the lead's website reads in a sentence ("... sepertinya belum punya website resmi"). */
export const websiteStatusText = (lead) => {
  const platform = lead?.website_platform?.label;
  if (!lead?.has_website) return platform ? `baru ada di ${platform}, belum punya website sendiri` : "belum punya website resmi";
  let host = lead.website || "";
  try {
    host = new URL(/^https?:\/\//i.test(host) ? host : `https://${host}`).hostname.replace(/^www\./, "");
  } catch {
    /* keep as typed */
  }
  return host ? `sudah punya website (${host})` : "sudah punya website";
};

/**
 * Fills a follow-up template ({salam}, {nama_usaha}, {kategori}, {lokasi},
 * {alamat}, {website}, {status_website}, {nama_pengirim}, {perusahaan},
 * {website_perusahaan}) for one lead. Unknown placeholders are left as they
 * are so a typo is visible.
 */
export const fillLeadTemplate = (text, lead, { sender = "", company = "", companyWebsite = "" } = {}) => {
  const values = {
    salam: greeting(),
    nama_usaha: lead?.name || "",
    kategori: lead?.category || "",
    lokasi: lead?.location || "",
    alamat: lead?.address || "",
    website: lead?.website || "",
    status_website: websiteStatusText(lead),
    nama_pengirim: sender,
    perusahaan: company,
    website_perusahaan: companyWebsite,
  };
  return String(text || "")
    .replace(/\{(\w+)\}/g, (match, key) => (key in values ? values[key] : match))
    .replace(/[ \t]+\n/g, "\n")
    .trim();
};

/**
 * The WhatsApp text and email for a lead: the lead's category template
 * (Pencarian & Pengaturan › Kategori) where set, else the default one.
 * Templates come with the list's filter options.
 */
export const leadMessage = (lead) => {
  const templates = useLeadStore().filterOptions?.message_templates;
  if (!templates || !lead) return null;
  const own = templates.categories?.[String(lead.category || "").trim().toLowerCase()] || {};
  const pick = (field) => own[field] || templates.defaults?.[field] || "";
  const context = { sender: firstName(useAuthStore().user?.name), company: templates.company || "", companyWebsite: templates.company_website || "" };
  return {
    wa: fillLeadTemplate(pick("wa_template"), lead, context),
    subject: fillLeadTemplate(pick("email_subject"), lead, context),
    body: fillLeadTemplate(pick("email_template"), lead, context),
  };
};

/** mailto link with the category's email subject and body filled in. */
export const mailtoUrl = (lead) => {
  if (!lead?.email) return "";
  const message = leadMessage(lead);
  const subject = message?.subject || `Penawaran untuk ${lead.name}`;
  const body = message?.body ? `&body=${encodeURIComponent(message.body)}` : "";
  return `mailto:${lead.email}?subject=${encodeURIComponent(subject)}${body}`;
};

/** wa.me link (Indonesian mobile, normalised by the API) with the category's text filled in. */
export const whatsappUrl = (lead) => {
  if (!lead?.whatsapp_number) return "";
  const text = leadMessage(lead)?.wa;
  return `https://wa.me/${lead.whatsapp_number}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
};
