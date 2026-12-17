import { Phone, MessageCircle, Mail, Users, StickyNote } from "lucide-vue-next";
import { t, localeTag } from "@/i18n";

export const ACTIVITY_TYPES = ["call", "whatsapp", "email", "meeting", "note"];

const ICONS = { call: Phone, whatsapp: MessageCircle, email: Mail, meeting: Users, note: StickyNote };
const TONES = { call: "info", whatsapp: "ok", email: "accent", meeting: "warn", note: "neutral" };

export const activityIcon = (type) => ICONS[type] || StickyNote;
export const activityTone = (type) => TONES[type] || "neutral";
// Written out in full so Tailwind keeps the classes.
const ICON_CLASSES = {
  call: "bg-ui-info-soft text-ui-info",
  whatsapp: "bg-ui-ok-soft text-ui-ok",
  email: "bg-ui-accent-soft text-ui-accent",
  meeting: "bg-ui-warn-soft text-ui-warn",
  note: "bg-ui-subtle text-ui-muted",
};
export const activityIconClass = (type) => ICON_CLASSES[type] || ICON_CLASSES.note;
export const activityTypeOptions = () => ACTIVITY_TYPES.map((value) => ({ value, label: t(`crm.type.${value}`) }));

/** Follow-up state → badge tone. */
export const FOLLOW_UP_TONES = { overdue: "bad", today: "warn", upcoming: "info", done: "ok" };

/** "Sen, 21 Des, 09.00" (adds the year when it is not this year). */
export const crmDateTime = (value) => {
  if (!value) return "";
  const d = new Date(value);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleString(localeTag(), { weekday: "short", day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }), hour: "2-digit", minute: "2-digit" });
};

/** "Hari ini 14.00" / "Besok 09.00" / "Terlambat 2 hari" style label for a follow-up. */
export const followUpWhen = (activity) => {
  const at = activity?.follow_up_at;
  if (!at) return "";
  const d = new Date(at);
  const time = d.toLocaleTimeString(localeTag(), { hour: "2-digit", minute: "2-digit" });
  const dayDiff = Math.round((startOfDay(d) - startOfDay(new Date())) / 86400000);
  if (activity.follow_up_state === "done") return t("crm.followUp.doneOn", { when: crmDateTime(activity.follow_up_done_at) });
  if (dayDiff < 0) return t("crm.followUp.overdueBy", { n: -dayDiff }, -dayDiff);
  if (dayDiff === 0) return t("crm.followUp.todayAt", { time });
  if (dayDiff === 1) return t("crm.followUp.tomorrowAt", { time });
  return crmDateTime(at);
};

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** Value for <input type="datetime-local"> in the browser's time. */
export const toLocalInput = (value) => {
  if (!value) return "";
  const d = new Date(value);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** Quick follow-up picks: N days from today at 09.00. */
export const FOLLOW_UP_PRESETS = [
  { key: "tomorrow", days: 1 },
  { key: "in3", days: 3 },
  { key: "in7", days: 7 },
];
export const presetDate = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(9, 0, 0, 0);
  return toLocalInput(d);
};

/** wa.me link for a subject's WhatsApp number (digits from the API). */
export const subjectWhatsappUrl = (subject) => (subject?.whatsapp ? `https://wa.me/${subject.whatsapp}` : null);
