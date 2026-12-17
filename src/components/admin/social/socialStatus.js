import { t } from "@/i18n";

export const SOCIAL_STATUSES = ["draft", "scheduled", "publishing", "published", "partial", "failed", "cancelled"];
export const SOCIAL_FORMATS = ["feed", "reels", "story"];

const TONES = { draft: "neutral", scheduled: "info", publishing: "accent", published: "ok", partial: "warn", failed: "bad", cancelled: "outline" };

export const socialStatusTone = (status) => TONES[status] || "neutral";

export const socialStatusOptions = () => SOCIAL_STATUSES.map((value) => ({ value, label: t(`social.status.${value}`) }));

export const socialDateTime = (value) =>
  value ? new Date(value).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";

/** The time that matters for the row: published, scheduled (also while sending or after a failed send), a draft's planned date, else last edit. */
export const socialWhen = (post) => {
  if (post.published_at) return { label: t("social.list.publishedAt"), value: socialDateTime(post.published_at) };
  if (post.scheduled_at) return { label: ["draft", "cancelled"].includes(post.status) ? t("social.list.plannedFor") : t("social.list.scheduledFor"), value: socialDateTime(post.scheduled_at) };
  return { label: t("social.list.updatedAt"), value: socialDateTime(post.updated_at) };
};

/** "Carousel · 6" / "Reels" / "Story · 2" */
export const socialFormatLabel = (post) => {
  const items = (post.media || []).filter((m) => m.role === "item").length;
  if (post.format === "feed") return items > 1 ? `${t("social.formats.carousel")} · ${items}` : t("social.formats.feed");
  if (post.format === "story") return items > 1 ? `${t("social.formats.story")} · ${items}` : t("social.formats.story");
  return t("social.formats.reels");
};

// Cover first (reels), then a local image (always loads), then whatever Drive thumbnail exists.
export const firstPreview = (post) => {
  const media = post.media || [];
  const pick = media.find((m) => m.role === "cover") || media.find((m) => m.local && m.type === "image") || media.find((m) => m.role === "item") || media[0];
  return pick?.preview_url || null;
};

export const formatDuration = (ms) => {
  if (!ms && ms !== 0) return "";
  const s = Math.round(ms / 100) / 10;
  return s >= 60 ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}` : `${s.toLocaleString("id-ID")} dtk`;
};
