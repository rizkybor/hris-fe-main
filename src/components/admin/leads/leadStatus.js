import { t } from "@/i18n";
import { useLeadStore } from "@/stores/lead";
import { useAuthStore } from "@/stores/auth";
import { firstName } from "@/utils/personName";

// Follow-up pipeline in order; "not_interested" is the way out at any stage.
export const LEAD_STATUSES = ["new", "contacted", "interested", "qualified", "proposal", "deal", "not_interested"];

const TONES = { new: "neutral", contacted: "info", interested: "warn", qualified: "accent", proposal: "accent", deal: "ok", not_interested: "bad" };

// What makes a lead "Berkualitas": a checklist that guides, not a gate.
export const QUALIFICATION_ITEMS = ["need", "decision_maker", "budget", "timeline"];

// Where a lead came from and why a lost one was lost. Suggestion lists only:
// the API accepts any short text (e.g. an event name), shown as it is.
export const LEAD_SOURCES = ["google_maps", "google_search", "import", "referral", "website", "instagram", "whatsapp", "event", "other"];
export const LOST_REASONS = ["no_need", "budget", "has_vendor", "timing", "no_response", "not_decision_maker", "other"];

export const leadSourceLabel = (value) => (!value ? "" : LEAD_SOURCES.includes(value) ? t(`leads.source.${value}`) : value);
export const lostReasonLabel = (value) => (!value ? "" : LOST_REASONS.includes(value) ? t(`leads.lost.reasons.${value}`) : value);

// Presets first, then values typed in before (from filter-options).
const withUsed = (presets, used, label) => [...new Set([...presets, ...(used || [])])].map((value) => ({ value, label: label(value) }));
export const leadSourceOptions = (used) => withUsed(LEAD_SOURCES, used, leadSourceLabel);
export const lostReasonOptions = (used) => withUsed(LOST_REASONS, used, lostReasonLabel);

export const leadStatusOptions = () => LEAD_STATUSES.map((value) => ({ value, label: t(`leads.status.${value}`), tone: TONES[value] }));

export const leadStatusTone = (status) => TONES[status] || "neutral";

const dateTime = (value, opts) => new Date(value).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", ...opts });

/**
 * When the follow-up status last changed: "Diubah 3 jam lalu" for the past
 * week, else "Diubah 12 Des 2026". Empty while the lead is untouched.
 * `title` is the full date and time for a tooltip.
 */
export const statusChanged = (lead) => {
  const value = lead?.status_changed_at;
  if (!value) return null;
  const seconds = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 1000));
  let when;
  if (seconds < 60) when = t("leads.statusChanged.justNow");
  else if (seconds < 3600) when = t("leads.statusChanged.minutesAgo", { n: Math.floor(seconds / 60) });
  else if (seconds < 86400) when = t("leads.statusChanged.hoursAgo", { n: Math.floor(seconds / 3600) });
  else if (seconds < 7 * 86400) when = t("leads.statusChanged.daysAgo", { n: Math.floor(seconds / 86400) });
  else when = dateTime(value, { day: "numeric", month: "short", year: "numeric" });
  return {
    label: t("leads.statusChanged.label", { when }),
    title: t("leads.statusChanged.title", { at: dateTime(value, { dateStyle: "long", timeStyle: "short" }) }),
  };
};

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
 * Fills a follow-up template ({salam}, {nama_usaha}, {nama_kontak}, {kategori}, {lokasi},
 * {alamat}, {website}, {status_website}, {nama_pengirim}, {perusahaan},
 * {website_perusahaan}) for one lead. Unknown placeholders are left as they
 * are so a typo is visible.
 */
export const fillLeadTemplate = (text, lead, { sender = "", company = "", companyWebsite = "" } = {}) => {
  const values = {
    salam: greeting(),
    nama_usaha: lead?.name || "",
    nama_kontak: lead?.contact_name || "Bapak/Ibu",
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
  const to = lead?.contact_email || lead?.email;
  if (!to) return "";
  const message = leadMessage(lead);
  const subject = message?.subject || `Penawaran untuk ${lead.name}`;
  const body = message?.body ? `&body=${encodeURIComponent(message.body)}` : "";
  return `mailto:${to}?subject=${encodeURIComponent(subject)}${body}`;
};

/**
 * WhatsApp link (Indonesian mobile, normalised by the API) with the category's
 * text filled in. api.whatsapp.com/send rather than wa.me: wa.me's redirect
 * can mangle emoji in the prefilled text (shown as "?" in WhatsApp Desktop).
 */
export const whatsappUrl = (lead) => {
  // The decision maker's own WhatsApp first: office lines rarely answer.
  const phone = lead?.contact_whatsapp || lead?.whatsapp_number;
  if (!phone) return "";
  const text = leadMessage(lead)?.wa;
  return `https://api.whatsapp.com/send?phone=${phone}${text ? `&text=${encodeURIComponent(text)}` : ""}`;
};
