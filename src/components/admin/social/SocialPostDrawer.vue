<script setup>
import { ref, computed, watch } from "vue";
import { useI18n } from "vue-i18n";
import { Facebook, Instagram, Save, Send, CalendarClock, ExternalLink, AlertTriangle, Link2, CheckCircle2, Ban, Undo2, FolderOpen, Film } from "lucide-vue-next";
import { UiDrawer, UiInput, UiButton, UiBadge, UiChips, UiAlert, UiSwitch } from "@/components/ui";
import SocialMediaPicker from "./SocialMediaPicker.vue";
import { useSocialStore } from "@/stores/social";
import { useToastStore } from "@/stores/toast";
import { errorMessage } from "@/helpers/errorHelper";
import { can } from "@/helpers/permissionHelper";
import { socialStatusTone, socialDateTime, socialFormatLabel, formatDuration } from "./socialStatus";

// Compose / edit one content-calendar entry: Feed (1 image/video or a
// carousel up to 10), Reels (1 video + optional cover) or Story (1–10
// frames). Media come from a Google Drive folder or an upload. The API
// checks the same rules; this only warns early.
const props = defineProps({
  post: { type: Object, default: null },
  settings: { type: Object, default: null },
});
const open = defineModel("open", { type: Boolean, default: false });
const emit = defineEmits(["saved"]);
const { t } = useI18n();
const store = useSocialStore();
const toast = useToastStore();

const IG_CAPTION_MAX = 2200;
const IG_HASHTAG_MAX = 30;

const form = ref({});
const media = ref([]);
const mode = ref("draft");
const errors = ref({});
const saving = ref(false);
const marking = ref("");

const connected = computed(() => !!props.settings?.connected);
const hasIg = computed(() => !!props.settings?.ig_user_id);
const editable = computed(() => (props.post ? props.post.editable && can("social-edit") : can("social-create")));
const canPublish = computed(() => can("social-publish"));

const toLocalInput = (value) => {
  if (!value) return "";
  const d = new Date(value);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

function reset() {
  const p = props.post;
  form.value = {
    format: p?.format || "feed",
    title: p?.title || "",
    notes: p?.notes || "",
    caption: p?.caption || "",
    link: p?.link || "",
    targets: p?.targets?.length ? [...p.targets] : connected.value && !hasIg.value ? ["facebook"] : ["instagram"],
    drive_folder_url: p?.drive_folder_url || "",
    share_to_feed: p?.share_to_feed ?? true,
    cover_seconds: p?.cover_offset_ms != null ? String(p.cover_offset_ms / 1000).replace(".", ",") : "",
    scheduled_at: toLocalInput(p?.scheduled_at),
  };
  media.value = (p?.media || []).map((m) => ({ key: `e${m.id}`, kind: "existing", id: m.id, role: m.role, type: m.type, name: m.name, preview: m.preview_url, width: m.width, height: m.height, duration_ms: m.duration_ms }));
  mode.value = p?.status === "scheduled" ? "schedule" : "draft";
  errors.value = {};
}

watch(open, (v) => v && reset());

function toggleTarget(target) {
  const list = form.value.targets;
  form.value.targets = list.includes(target) ? list.filter((x) => x !== target) : [...list, target];
}

const formatOptions = computed(() => ["feed", "reels", "story"].map((value) => ({ value, label: t(`social.formats.${value}`) })));

const wantsIg = computed(() => form.value.targets?.includes("instagram"));
const wantsFb = computed(() => form.value.targets?.includes("facebook"));
const items = computed(() => media.value.filter((m) => m.role === "item"));
const videos = computed(() => items.value.filter((m) => m.type === "video"));
const hasCover = computed(() => media.value.some((m) => m.role === "cover"));
const coverMedia = computed(() => media.value.find((m) => m.role === "cover") || null);

// Only Reels have a cover. With the video plus an image (e.g. cover.png from
// the Drive folder) the image becomes the cover automatically, preferring one
// named cover/sampul/thumbnail; without an image the cover comes from a
// second in the video. Same rule as the API.
const COVER_NAME = /cover|sampul|thumbnail/i;
watch(
  () => [form.value?.format, media.value.map((m) => `${m.key}:${m.role}:${m.type}`).join("|")],
  () => {
    if (!form.value) return;
    if (form.value.format !== "reels") {
      if (media.value.some((m) => m.role === "cover")) media.value = media.value.map((m) => (m.role === "cover" ? { ...m, role: "item" } : m));
      return;
    }
    if (media.value.some((m) => m.role === "cover")) return;
    const list = media.value.filter((m) => m.role === "item");
    const images = list.filter((m) => m.type === "image");
    if (!images.length || list.filter((m) => m.type === "video").length !== 1) return;
    const pick = images.find((m) => COVER_NAME.test(m.name || "")) || images[0];
    media.value = media.value.map((m) => (m === pick ? { ...m, role: "cover" } : m));
  }
);

// "Use a second of the video" instead: drop the cover image from the post.
function useVideoSecond() {
  media.value = media.value.filter((m) => m.role !== "cover");
}
const captionLength = computed(() => [...(form.value.caption || "")].length);
const hashtagCount = computed(() => (form.value.caption || "").match(/#[\p{L}\p{N}_]+/gu)?.length || 0);
const sec = (m) => (m.duration_ms != null ? m.duration_ms / 1000 : null);

const warnings = computed(() => {
  const f = form.value.format;
  const list = [];
  if (items.value.length > 10) list.push(t("social.compose.maxItems"));
  if (f === "feed") {
    if (wantsIg.value && !items.value.length) list.push(t("social.compose.igNeedsMedia"));
    if (wantsIg.value && items.value.some((m) => m.type === "image" && m.width && m.height && (m.width / m.height < 0.795 || m.width / m.height > 1.915))) list.push(t("social.compose.igRatio"));
    if (wantsFb.value && items.value.length > 1 && videos.value.length) list.push(t("social.compose.fbAlbumVideo"));
    if (wantsIg.value && items.value.length > 1 && videos.value.some((m) => sec(m) > 60)) list.push(t("social.compose.carouselVideo"));
    if (wantsIg.value && wantsFb.value && form.value.link) list.push(t("social.compose.igLinkNote"));
  }
  if (f === "reels") {
    if (items.value.length !== 1 || videos.value.length !== 1) list.push(t("social.compose.reelsOneVideo"));
    const s = videos.value[0] ? sec(videos.value[0]) : null;
    if (s !== null && s < 3) list.push(t("social.compose.videoMin"));
    if (s !== null && wantsFb.value && s > 90) list.push(t("social.compose.fbReelsMax"));
    const v = videos.value[0];
    if (v?.width && v?.height && Math.abs(v.width / v.height - 9 / 16) > 0.02) list.push(t("social.compose.reelsRatio"));
  }
  if (f === "story") {
    if (!items.value.length) list.push(t("social.compose.storyNeedsMedia"));
    if (videos.value.some((m) => sec(m) > 60)) list.push(t("social.compose.storyVideoMax"));
  }
  if (wantsIg.value && f !== "story" && captionLength.value > IG_CAPTION_MAX) list.push(t("social.compose.igCaptionMax", { max: IG_CAPTION_MAX }));
  if (wantsIg.value && f !== "story" && hashtagCount.value > IG_HASHTAG_MAX) list.push(t("social.compose.igHashtagMax", { max: IG_HASHTAG_MAX }));
  return list;
});

const modeOptions = computed(() =>
  [
    { value: "draft", label: t("social.compose.modes.draft") },
    { value: "publish", label: t("social.compose.modes.publish"), show: canPublish.value && connected.value },
    { value: "schedule", label: t("social.compose.modes.schedule"), show: canPublish.value },
  ].filter((o) => o.show !== false)
);

const submitLabel = computed(() => t(`social.compose.submit.${mode.value}`));
const submitIcon = computed(() => ({ draft: Save, publish: Send, schedule: CalendarClock })[mode.value]);

function mediaPayload() {
  return media.value.map((m) => {
    const base = { kind: m.kind, role: m.role };
    if (m.kind === "existing") return { ...base, id: m.id };
    if (m.kind === "drive") return { ...base, drive_file_id: m.drive_file_id };
    return { ...base, file: m.file, width: m.width || undefined, height: m.height || undefined, duration_ms: m.duration_ms ?? undefined };
  });
}

async function submit() {
  errors.value = {};
  if (!form.value.targets.length) {
    errors.value = { targets: t("social.compose.targetsRequired") };
    return;
  }
  saving.value = true;
  try {
    const f = form.value;
    const cover = f.format === "reels" && !hasCover.value && String(f.cover_seconds).trim() !== "" ? Math.round(parseFloat(String(f.cover_seconds).replace(",", ".")) * 1000) : null;
    const payload = {
      format: f.format,
      title: f.title || null,
      notes: f.notes || null,
      caption: f.format === "story" ? null : f.caption || null,
      link: f.format === "feed" && wantsFb.value ? f.link || null : null,
      targets: f.targets,
      drive_folder_url: f.drive_folder_url || null,
      share_to_feed: f.share_to_feed,
      cover_offset_ms: Number.isFinite(cover) ? cover : null,
      media: mediaPayload(),
      action: mode.value,
      scheduled_at: mode.value !== "publish" && f.scheduled_at ? new Date(f.scheduled_at).toISOString() : null,
    };
    const res = await store.savePost(props.post?.id, payload);
    toast.success(res.message || t("social.compose.saved"));
    open.value = false;
    emit("saved", res.data);
  } catch (err) {
    const fieldErrors = err?.response?.data?.errors || {};
    errors.value = Object.fromEntries(Object.entries(fieldErrors).map(([k, v]) => [k.split(".")[0], Array.isArray(v) ? v[0] : v]));
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  } finally {
    saving.value = false;
  }
}

async function mark(status) {
  marking.value = status;
  try {
    await store.markPost(props.post.id, { status });
    toast.success(t(`social.mark.done.${status}`));
    open.value = false;
    emit("saved");
  } catch (err) {
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  } finally {
    marking.value = "";
  }
}

const canMark = computed(() => !!props.post && can("social-edit") && props.post.status !== "publishing");
const sentByOpus = computed(() => !!(props.post?.fb_post_id || props.post?.ig_media_id));
const title = computed(() => (!props.post ? t("social.compose.newTitle") : editable.value ? t("social.compose.editTitle") : t("social.compose.viewTitle")));
</script>

<template>
  <UiDrawer v-model:open="open" size="lg" :title="title" :description="post?.title || settings?.page_name || ''">
    <!-- Read-only view of a post that already went out (or that this user can't edit). -->
    <div v-if="post && !editable" class="space-y-4">
      <div class="flex flex-wrap items-center gap-2">
        <UiBadge :tone="socialStatusTone(post.status)" dot>{{ $t(`social.status.${post.status}`) }}</UiBadge>
        <UiBadge tone="outline">{{ socialFormatLabel(post) }}</UiBadge>
        <span v-if="post.published_at || post.scheduled_at" class="text-ui-cap text-ui-muted">{{ socialDateTime(post.published_at || post.scheduled_at) }}</span>
      </div>
      <div v-if="post.media?.length" class="grid grid-cols-3 gap-2">
        <div v-for="m in post.media" :key="m.id" class="relative aspect-square rounded-ui-control overflow-hidden border border-ui-line bg-ui-subtle">
          <img v-if="m.preview_url" :src="m.preview_url" alt="" loading="lazy" referrerpolicy="no-referrer" @error="(e) => (e.target.style.opacity = 0)" class="w-full h-full object-cover" />
          <span v-if="m.type === 'video'" class="absolute bottom-1 left-1 inline-flex items-center gap-0.5 rounded bg-black/60 text-white text-[10px] px-1"><Film class="w-3 h-3" />{{ formatDuration(m.duration_ms) }}</span>
          <span v-if="m.role === 'cover'" class="absolute top-1 left-1 rounded bg-black/60 text-white text-[10px] px-1">{{ $t("social.media.cover") }}</span>
        </div>
      </div>
      <p class="whitespace-pre-wrap break-words text-ui-body text-ui-text">{{ post.caption || "—" }}</p>
      <p v-if="post.notes" class="whitespace-pre-wrap break-words text-ui-small text-ui-muted rounded-ui-card bg-ui-subtle px-3 py-2">{{ post.notes }}</p>
      <div class="flex flex-wrap gap-2">
        <UiButton v-if="post.fb_permalink" size="sm" variant="secondary" :icon="Facebook" :icon-right="ExternalLink" :href="post.fb_permalink" target="_blank" rel="noopener">{{ $t("social.list.openFacebook") }}</UiButton>
        <UiButton v-if="post.ig_permalink" size="sm" variant="secondary" :icon="Instagram" :icon-right="ExternalLink" :href="post.ig_permalink" target="_blank" rel="noopener">{{ $t("social.list.openInstagram") }}</UiButton>
        <UiButton v-if="post.drive_folder_url" size="sm" variant="secondary" :icon="FolderOpen" :icon-right="ExternalLink" :href="post.drive_folder_url" target="_blank" rel="noopener">{{ $t("social.media.openDrive") }}</UiButton>
      </div>
      <UiAlert v-for="(msg, target) in post.errors || {}" :key="target" tone="bad" :title="$t(`social.targets.${target}`)" :message="msg" />
    </div>

    <form v-else id="social-post-form" class="space-y-5" @submit.prevent="submit">
      <UiAlert v-if="!connected" tone="warn" :message="$t('social.compose.notConnected')" />
      <UiAlert v-for="(msg, target) in post?.errors || {}" :key="target" tone="bad" :title="$t('social.compose.lastError', { target: $t(`social.targets.${target}`) })" :message="msg" />

      <!-- Format -->
      <div class="space-y-2">
        <p class="text-ui-small font-medium text-ui-ink">{{ $t("social.compose.format") }}</p>
        <UiChips v-model="form.format" :options="formatOptions" class="max-sm:[&>button]:flex-1 max-sm:[&>button]:justify-center" />
        <p class="text-ui-cap text-ui-muted">{{ $t(`social.compose.formatHint.${form.format}`) }}</p>
      </div>

      <!-- Targets -->
      <div>
        <p class="text-ui-small font-medium text-ui-ink mb-2">{{ $t("social.compose.targets") }}</p>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            class="ui-press flex items-center gap-3 rounded-ui-card border px-3.5 py-3 text-left disabled:opacity-50 disabled:cursor-not-allowed"
            :class="form.targets?.includes('instagram') ? 'border-ui-ink bg-ui-subtle' : 'border-ui-line hover:bg-ui-hover'"
            :aria-pressed="form.targets?.includes('instagram')"
            :disabled="connected && !hasIg && !form.targets?.includes('instagram')"
            @click="toggleTarget('instagram')"
          >
            <Instagram class="w-5 h-5 shrink-0 text-[#E1306C]" />
            <span class="min-w-0">
              <span class="block text-ui-small font-medium text-ui-ink">{{ $t(`social.compose.igAs.${form.format}`) }}</span>
              <span class="block text-ui-cap text-ui-muted truncate">{{ settings?.ig_username ? `@${settings.ig_username}` : $t("social.compose.igNotLinked") }}</span>
            </span>
            <input type="checkbox" class="ml-auto w-4 h-4 pointer-events-none accent-[rgb(var(--ui-ink))]" :checked="form.targets?.includes('instagram')" tabindex="-1" />
          </button>
          <button
            type="button"
            class="ui-press flex items-center gap-3 rounded-ui-card border px-3.5 py-3 text-left"
            :class="form.targets?.includes('facebook') ? 'border-ui-ink bg-ui-subtle' : 'border-ui-line hover:bg-ui-hover'"
            :aria-pressed="form.targets?.includes('facebook')"
            @click="toggleTarget('facebook')"
          >
            <Facebook class="w-5 h-5 shrink-0 text-[#1877F2]" />
            <span class="min-w-0">
              <span class="block text-ui-small font-medium text-ui-ink">{{ $t(`social.compose.fbAs.${form.format}`) }}</span>
              <span class="block text-ui-cap text-ui-muted truncate">{{ settings?.page_name || $t("social.compose.page") }}</span>
            </span>
            <input type="checkbox" class="ml-auto w-4 h-4 pointer-events-none accent-[rgb(var(--ui-ink))]" :checked="form.targets?.includes('facebook')" tabindex="-1" />
          </button>
        </div>
        <p v-if="errors.targets" class="text-ui-cap text-ui-bad mt-1.5">{{ errors.targets }}</p>
      </div>

      <UiInput v-model="form.title" :label="$t('social.compose.titleLabel')" :placeholder="$t('social.compose.titlePlaceholder')" :error="errors.title || ''" />

      <SocialMediaPicker v-model="media" v-model:folder-url="form.drive_folder_url" :format="form.format" :error="errors.media || errors.drive_folder_url || ''" />

      <div v-if="form.format === 'reels'" class="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
        <UiInput v-if="!hasCover" v-model="form.cover_seconds" :label="$t('social.compose.coverSeconds')" placeholder="1,3" :hint="$t('social.compose.coverSecondsHint')" />
        <div v-else>
          <p class="block text-ui-small font-medium text-ui-ink mb-1.5">{{ $t("social.compose.coverLabel") }}</p>
          <div class="flex items-center gap-3 rounded-ui-card border border-ui-line p-2">
            <img v-if="coverMedia?.preview" :src="coverMedia.preview" alt="" referrerpolicy="no-referrer" @error="(e) => (e.target.style.opacity = 0)" class="w-10 h-[72px] rounded object-cover bg-ui-subtle shrink-0" />
            <div class="min-w-0">
              <p class="text-ui-small text-ui-ink truncate">{{ $t("social.compose.coverFromImageName", { name: coverMedia?.name || "" }) }}</p>
              <button type="button" class="text-ui-cap text-ui-accent hover:underline" @click="useVideoSecond">{{ $t("social.compose.coverUseSecond") }}</button>
            </div>
          </div>
        </div>
        <div class="rounded-ui-card border border-ui-line px-3.5 py-2.5 sm:mt-6">
          <UiSwitch v-model="form.share_to_feed" :label="$t('social.compose.shareToFeed')" />
        </div>
      </div>

      <div v-if="form.format !== 'story'">
        <UiInput v-model="form.caption" :rows="8" :label="$t('social.compose.caption')" :placeholder="$t('social.compose.captionPlaceholder')" :error="errors.caption || ''" />
        <p class="flex flex-wrap justify-end gap-x-3 text-ui-cap tabular-nums -mt-1" :class="wantsIg && (captionLength > IG_CAPTION_MAX || hashtagCount > IG_HASHTAG_MAX) ? 'text-ui-bad' : 'text-ui-muted'">
          <span>{{ wantsIg ? `${captionLength} / ${IG_CAPTION_MAX}` : captionLength }} {{ $t("social.compose.chars") }}</span>
          <span v-if="hashtagCount">{{ hashtagCount }}{{ wantsIg ? ` / ${IG_HASHTAG_MAX}` : "" }} hashtag</span>
        </p>
      </div>
      <p v-else class="text-ui-cap text-ui-muted">{{ $t("social.compose.storyNoCaption") }}</p>

      <UiInput v-if="form.format === 'feed' && wantsFb" v-model="form.link" type="url" :icon="Link2" :label="$t('social.compose.link')" placeholder="https://jcdigital.co.id" :hint="$t('social.compose.linkHint')" :error="errors.link || ''" />

      <UiInput v-model="form.notes" :rows="3" :label="$t('social.compose.notes')" :placeholder="$t('social.compose.notesPlaceholder')" :hint="$t('social.compose.notesHint')" />

      <ul v-if="warnings.length" class="rounded-ui-card border border-ui-warn/40 bg-ui-warn-soft px-3.5 py-2.5 space-y-1">
        <li v-for="w in warnings" :key="w" class="flex gap-2 text-ui-cap text-ui-text"><AlertTriangle class="w-3.5 h-3.5 mt-0.5 shrink-0 text-ui-warn" />{{ w }}</li>
      </ul>

      <div class="space-y-3">
        <p class="text-ui-small font-medium text-ui-ink">{{ $t("social.compose.when") }}</p>
        <UiChips v-model="mode" :options="modeOptions" class="max-sm:[&>button]:flex-1 max-sm:[&>button]:justify-center" />
        <UiInput
          v-if="mode !== 'publish'"
          v-model="form.scheduled_at"
          type="datetime-local"
          :label="mode === 'schedule' ? $t('social.compose.scheduledAt') : $t('social.compose.plannedAt')"
          :hint="mode === 'schedule' ? $t('social.compose.scheduleHint') : $t('social.compose.plannedHint')"
          :error="errors.scheduled_at || ''"
          :required="mode === 'schedule'"
        />
        <p v-if="!canPublish" class="text-ui-cap text-ui-muted">{{ $t("social.compose.noPublishPermission") }}</p>
      </div>
    </form>

    <template #footer="{ close }">
      <div class="flex flex-wrap items-center justify-end gap-2 w-full">
        <div v-if="canMark" class="flex flex-wrap gap-1 mr-auto">
          <UiButton v-if="post.status !== 'published'" variant="ghost" size="sm" :icon="CheckCircle2" :loading="marking === 'published'" @click="mark('published')">{{ $t("social.mark.published") }}</UiButton>
          <UiButton v-if="!sentByOpus && !['cancelled', 'published'].includes(post.status)" variant="ghost" size="sm" :icon="Ban" :loading="marking === 'cancelled'" @click="mark('cancelled')">{{ $t("social.mark.cancelled") }}</UiButton>
          <UiButton v-if="!sentByOpus && ['cancelled', 'published'].includes(post.status)" variant="ghost" size="sm" :icon="Undo2" :loading="marking === 'draft'" @click="mark('draft')">{{ $t("social.mark.draft") }}</UiButton>
        </div>
        <UiButton variant="secondary" @click="close">{{ editable ? $t("common.actions.cancel") : $t("social.compose.close") }}</UiButton>
        <UiButton v-if="editable" type="submit" form="social-post-form" :icon="submitIcon" :loading="saving">{{ submitLabel }}</UiButton>
      </div>
    </template>
  </UiDrawer>
</template>
