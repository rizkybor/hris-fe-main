<script setup>
import { ref, computed } from "vue";
import { useI18n } from "vue-i18n";
import { FolderOpen, Upload, X, ChevronLeft, ChevronRight, Film, Image as ImageIcon, Star, Check, RefreshCw } from "lucide-vue-next";
import { UiInput, UiButton, UiBadge } from "@/components/ui";
import { useSocialStore } from "@/stores/social";
import { errorMessage } from "@/helpers/errorHelper";
import { formatDuration } from "./socialStatus";

// Ordered media of one post. Entries:
// { key, kind: existing|drive|upload, id?, drive_file_id?, file?, role: item|cover,
//   type: image|video, name, preview, width, height, duration_ms }
const media = defineModel({ type: Array, default: () => [] });
const folderUrl = defineModel("folderUrl", { type: String, default: "" });
const props = defineProps({
  format: { type: String, default: "feed" },
  error: { type: String, default: "" },
  disabled: { type: Boolean, default: false },
});
const { t } = useI18n();
const store = useSocialStore();

const MAX_ITEMS = 10;
let seq = 0;
const nextKey = () => `m${Date.now()}-${seq++}`;

const folder = ref(null); // { files: [...] }
const picked = ref(new Set());
const loadingFolder = ref(false);
const folderError = ref("");

const items = computed(() => media.value.filter((m) => m.role === "item"));
const accept = computed(() => (props.format === "reels" ? "video/mp4,video/quicktime,image/jpeg,image/png" : "image/jpeg,image/png,video/mp4,video/quicktime"));

const ruleHint = computed(() => t(`social.media.rules.${props.format}`));

async function loadFolder() {
  folderError.value = "";
  if (!folderUrl.value.trim()) return;
  loadingFolder.value = true;
  try {
    folder.value = await store.fetchDriveFolder(folderUrl.value.trim());
    const already = new Set(media.value.map((m) => m.drive_file_id).filter(Boolean));
    picked.value = new Set(folder.value.files.filter((f) => !already.has(f.id)).map((f) => f.id));
  } catch (err) {
    folder.value = null;
    folderError.value = err?.response?.data?.errors?.url?.[0] || errorMessage(err, "");
  } finally {
    loadingFolder.value = false;
  }
}

function togglePick(id) {
  const next = new Set(picked.value);
  next.has(id) ? next.delete(id) : next.add(id);
  picked.value = next;
}

function addPicked() {
  const files = folder.value.files.filter((f) => picked.value.has(f.id));
  const hasCover = media.value.some((m) => m.role === "cover");
  const added = files.map((f) => ({
    key: nextKey(),
    kind: "drive",
    drive_file_id: f.id,
    role: props.format === "reels" && f.is_cover && !hasCover ? "cover" : "item",
    type: f.type,
    name: f.name,
    preview: f.thumbnail_url,
    width: f.width,
    height: f.height,
    duration_ms: f.duration_ms,
  }));
  media.value = [...media.value, ...added];
  folder.value = null;
}

function readVideo(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => resolve({ url, width: video.videoWidth || null, height: video.videoHeight || null, duration_ms: Number.isFinite(video.duration) ? Math.round(video.duration * 1000) : null });
    video.onerror = () => resolve({ url, width: null, height: null, duration_ms: null });
    video.src = url;
  });
}

function readImage(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ url, width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve({ url, width: null, height: null });
    img.src = url;
  });
}

async function onFiles(event) {
  const files = [...(event.target.files || [])];
  event.target.value = "";
  const added = [];
  for (const file of files) {
    const isVideo = file.type.startsWith("video/");
    if (!["image/jpeg", "image/png", "video/mp4", "video/quicktime"].includes(file.type)) continue;
    const meta = isVideo ? await readVideo(file) : await readImage(file);
    added.push({ key: nextKey(), kind: "upload", file, role: "item", type: isVideo ? "video" : "image", name: file.name, preview: meta.url, width: meta.width, height: meta.height, duration_ms: meta.duration_ms ?? null });
  }
  media.value = [...media.value, ...added];
}

function move(entry, dir) {
  const list = [...media.value];
  const i = list.indexOf(entry);
  const j = i + dir;
  if (j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  media.value = list;
}

function remove(entry) {
  media.value = media.value.filter((m) => m !== entry);
}

function toggleCover(entry) {
  media.value = media.value.map((m) => (m === entry ? { ...m, role: m.role === "cover" ? "item" : "cover" } : m.role === "cover" ? { ...m, role: "item" } : m));
}

const itemNumber = (entry) => items.value.indexOf(entry) + 1;
const sizeLabel = (m) => [m.width && m.height ? `${m.width}×${m.height}` : "", m.type === "video" ? formatDuration(m.duration_ms) : ""].filter(Boolean).join(" · ");
</script>

<template>
  <div class="space-y-3">
    <div class="flex items-baseline justify-between gap-3">
      <p class="text-ui-small font-medium text-ui-ink">{{ $t("social.media.title") }} <span class="text-ui-muted font-normal tabular-nums">({{ items.length }}/{{ MAX_ITEMS }})</span></p>
      <p class="text-ui-cap text-ui-muted text-right">{{ ruleHint }}</p>
    </div>

    <!-- Sources -->
    <div class="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2 items-start">
      <form class="flex gap-2 min-w-0" @submit.prevent="loadFolder">
        <UiInput v-model="folderUrl" :icon="FolderOpen" :placeholder="$t('social.media.drivePlaceholder')" class="flex-1 min-w-0" :disabled="disabled" :error="folderError" />
        <UiButton type="submit" variant="secondary" :icon="RefreshCw" :loading="loadingFolder" :disabled="disabled || !folderUrl.trim()">{{ $t("social.media.load") }}</UiButton>
      </form>
      <label class="ui-press inline-flex items-center justify-center gap-2 h-9 px-3 rounded-ui-control border border-ui-line bg-ui-surface text-ui-small font-medium text-ui-ink hover:bg-ui-hover cursor-pointer" :class="disabled ? 'opacity-50 pointer-events-none' : ''">
        <Upload class="w-4 h-4" />{{ $t("social.media.upload") }}
        <input type="file" multiple :accept="accept" class="sr-only" @change="onFiles" />
      </label>
    </div>

    <!-- Drive folder picker -->
    <div v-if="folder" class="rounded-ui-card border border-ui-line bg-ui-subtle/40 p-3 space-y-3">
      <p v-if="!folder.files.length" class="text-ui-small text-ui-muted">{{ $t("social.media.folderEmpty") }}</p>
      <template v-else>
        <div class="grid grid-cols-3 sm:grid-cols-5 gap-2">
          <button
            v-for="f in folder.files"
            :key="f.id"
            type="button"
            class="ui-press relative aspect-square rounded-ui-control overflow-hidden border-2 bg-ui-surface"
            :class="picked.has(f.id) ? 'border-ui-ink' : 'border-transparent opacity-60'"
            :title="f.name"
            @click="togglePick(f.id)"
          >
            <img :src="f.thumbnail_url" alt="" loading="lazy" referrerpolicy="no-referrer" @error="(e) => (e.target.style.opacity = 0)" class="w-full h-full object-cover" />
            <span v-if="f.type === 'video'" class="absolute bottom-1 left-1 inline-flex items-center gap-0.5 rounded bg-black/60 text-white text-[10px] px-1"><Film class="w-3 h-3" />{{ formatDuration(f.duration_ms) }}</span>
            <span v-if="f.is_cover" class="absolute top-1 left-1 rounded bg-black/60 text-white text-[10px] px-1">{{ $t("social.media.cover") }}</span>
            <span v-if="picked.has(f.id)" class="absolute top-1 right-1 w-5 h-5 rounded-full bg-ui-ink text-white inline-flex items-center justify-center"><Check class="w-3 h-3" /></span>
            <span class="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent text-white text-[10px] px-1 pt-3 truncate text-left" :class="f.type === 'video' ? 'hidden' : ''">{{ f.name }}</span>
          </button>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-ui-cap text-ui-muted">{{ $t("social.media.folderHint", { n: folder.files.length }) }}</span>
          <div class="flex gap-2">
            <UiButton size="sm" variant="ghost" @click="folder = null">{{ $t("common.actions.cancel") }}</UiButton>
            <UiButton size="sm" :icon="Check" :disabled="!picked.size" @click="addPicked">{{ $t("social.media.usePicked", { n: picked.size }) }}</UiButton>
          </div>
        </div>
      </template>
    </div>

    <!-- Selected media -->
    <div v-if="media.length" class="grid grid-cols-2 sm:grid-cols-3 gap-2">
      <div v-for="(m, i) in media" :key="m.key" class="group relative rounded-ui-control overflow-hidden border border-ui-line bg-ui-subtle">
        <div class="aspect-square">
          <video v-if="m.type === 'video' && m.kind === 'upload'" :src="`${m.preview}#t=0.5`" muted playsinline preload="metadata" class="w-full h-full object-cover"></video>
          <img v-else-if="m.preview" :src="m.preview" alt="" loading="lazy" referrerpolicy="no-referrer" @error="(e) => (e.target.style.opacity = 0)" class="w-full h-full object-cover" />
          <span v-else class="w-full h-full inline-flex items-center justify-center text-ui-faint"><component :is="m.type === 'video' ? Film : ImageIcon" class="w-6 h-6" /></span>
        </div>
        <div class="absolute top-1 left-1 flex gap-1">
          <UiBadge v-if="m.role === 'cover'" tone="accent">{{ $t("social.media.cover") }}</UiBadge>
          <span v-else class="min-w-5 h-5 px-1 rounded-full bg-black/60 text-white text-[11px] inline-flex items-center justify-center tabular-nums">{{ itemNumber(m) }}</span>
          <span v-if="m.type === 'video'" class="h-5 px-1 rounded-full bg-black/60 text-white text-[10px] inline-flex items-center gap-0.5"><Film class="w-3 h-3" />{{ formatDuration(m.duration_ms) }}</span>
        </div>
        <button v-if="!disabled" type="button" class="ui-press absolute top-1 right-1 w-6 h-6 rounded-full bg-black/60 text-white inline-flex items-center justify-center hover:bg-ui-bad" :aria-label="$t('social.media.remove')" @click="remove(m)"><X class="w-3.5 h-3.5" /></button>
        <div class="px-2 py-1.5 bg-ui-surface border-t border-ui-line">
          <p class="text-[11px] text-ui-text truncate" :title="m.name">{{ m.name || "—" }}</p>
          <div class="flex items-center justify-between gap-1">
            <span class="text-[10px] text-ui-muted tabular-nums truncate">{{ sizeLabel(m) }}</span>
            <div v-if="!disabled" class="flex items-center shrink-0">
              <button v-if="format === 'reels' && m.type === 'image'" type="button" class="w-6 h-6 inline-flex items-center justify-center rounded text-ui-muted hover:text-ui-ink hover:bg-ui-hover" :class="m.role === 'cover' ? 'text-ui-accent' : ''" :title="$t('social.media.setCover')" @click="toggleCover(m)"><Star class="w-3.5 h-3.5" /></button>
              <button type="button" class="w-6 h-6 inline-flex items-center justify-center rounded text-ui-muted hover:text-ui-ink hover:bg-ui-hover disabled:opacity-30" :disabled="i === 0" :aria-label="$t('social.media.moveLeft')" @click="move(m, -1)"><ChevronLeft class="w-3.5 h-3.5" /></button>
              <button type="button" class="w-6 h-6 inline-flex items-center justify-center rounded text-ui-muted hover:text-ui-ink hover:bg-ui-hover disabled:opacity-30" :disabled="i === media.length - 1" :aria-label="$t('social.media.moveRight')" @click="move(m, 1)"><ChevronRight class="w-3.5 h-3.5" /></button>
            </div>
          </div>
        </div>
      </div>
    </div>
    <p v-else class="text-ui-cap text-ui-muted rounded-ui-card border border-dashed border-ui-line px-4 py-6 text-center">{{ $t("social.media.empty") }}</p>
    <p v-if="error" class="text-ui-cap text-ui-bad">{{ error }}</p>
  </div>
</template>
