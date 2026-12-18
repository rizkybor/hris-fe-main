<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from "vue";
import { useI18n } from "vue-i18n";
import { Plus, Settings, Search, Facebook, Instagram, Send, RotateCcw, Edit, Trash2, Eye, ImageOff, Share2, FileSpreadsheet, Film } from "lucide-vue-next";
import { UiPageHeader, UiButton, UiInput, UiChips, UiTable, UiBadge, UiEmpty, UiPagination, UiAlert, UiSelect } from "@/components/ui";
import SocialPostDrawer from "@/components/admin/social/SocialPostDrawer.vue";
import SocialImportModal from "@/components/admin/social/SocialImportModal.vue";
import SocialPublishProgress from "@/components/admin/social/SocialPublishProgress.vue";
import { socialStatusTone, socialWhen, socialFormatLabel, firstPreview, SOCIAL_STATUSES, SOCIAL_FORMATS } from "@/components/admin/social/socialStatus";
import { useSocialStore } from "@/stores/social";
import { useToastStore } from "@/stores/toast";
import { useAlertModalStore } from "@/stores/alertModal";
import { errorMessage } from "@/helpers/errorHelper";
import { can } from "@/helpers/permissionHelper";

const { t } = useI18n();
const store = useSocialStore();
const toast = useToastStore();
const alertModal = useAlertModalStore();

const list = ref({ status: "", format: "", search: "", page: 1 });
const searchInput = ref("");
const loaded = ref(false);
const drawerOpen = ref(false);
const editing = ref(null);
const importOpen = ref(false);
const busy = ref(new Set()); // post ids with a publish/delete request running

const posts = computed(() => store.posts);
const rows = computed(() => posts.value.items);
const settings = computed(() => store.settings);

const statusChips = computed(() => {
  const counts = posts.value.counts || {};
  const total = Object.values(counts).reduce((a, b) => a + Number(b), 0);
  return [
    { value: "", label: t("social.list.all"), count: total },
    ...SOCIAL_STATUSES.filter((s) => s !== "publishing" || counts[s]).map((s) => ({ value: s, label: t(`social.status.${s}`), count: Number(counts[s] || 0) })),
  ];
});

const formatFilterOptions = computed(() => [{ value: "", label: t("social.list.allFormats") }, ...SOCIAL_FORMATS.map((value) => ({ value, label: t(`social.formats.${value}`) }))]);

const columns = computed(() => [
  { key: "post", label: t("social.list.columns.post") },
  { key: "targets", label: t("social.list.columns.targets") },
  { key: "status", label: t("social.list.columns.status") },
  { key: "when", label: t("social.list.columns.when") },
  { key: "actions", label: "", align: "right" },
]);

async function load() {
  try {
    await store.fetchPosts({ ...list.value });
  } catch (err) {
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  } finally {
    loaded.value = true;
  }
}

let searchTimer;
watch(searchInput, (v) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => (list.value = { ...list.value, search: v.trim(), page: 1 }), 350);
});
watch(() => [list.value.status, list.value.format], () => (list.value.page = 1));
watch(list, load, { deep: true });

// While something is being sent, refresh quietly until it finishes.
let pollTimer;
const hasPublishing = computed(() => rows.value.some((p) => p.status === "publishing"));
watch(hasPublishing, (v) => {
  clearInterval(pollTimer);
  if (v) pollTimer = setInterval(() => store.fetchPosts({ ...list.value }).catch(() => {}), 4000);
});
onBeforeUnmount(() => {
  clearInterval(pollTimer);
  clearTimeout(searchTimer);
});

onMounted(() => {
  load();
  store.fetchSettings().catch(() => {});
});

function openNew() {
  editing.value = null;
  drawerOpen.value = true;
}

function openPost(post) {
  editing.value = post;
  drawerOpen.value = true;
}

const canRetry = (post) => can("social-publish") && !!settings.value?.connected && ["draft", "scheduled", "failed", "partial"].includes(post.status);
const retryLabel = (post) => (["failed", "partial"].includes(post.status) ? t("social.list.retry") : t("social.list.publishNow"));

async function publishNow(post) {
  const ok = await alertModal.confirm(
    ["failed", "partial"].includes(post.status) ? t("social.list.retryConfirm") : t("social.list.publishConfirm"),
    { confirmText: retryLabel(post) }
  );
  if (!ok) return;
  busy.value = new Set(busy.value).add(post.id);
  try {
    await store.publishPost(post.id);
    toast.success(t("social.list.sending"));
    await load();
  } catch (err) {
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  } finally {
    const next = new Set(busy.value);
    next.delete(post.id);
    busy.value = next;
  }
}

async function removePost(post) {
  const sent = post.fb_post_id || post.ig_media_id;
  const ok = await alertModal.confirm(sent ? t("social.list.deleteSentConfirm") : t("social.list.deleteConfirm"), { type: "danger", confirmText: t("social.list.delete") });
  if (!ok) return;
  try {
    await store.deletePost(post.id);
    toast.success(t("social.list.deleted"));
    await load();
  } catch (err) {
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  }
}

const firstError = (post) => Object.values(post.errors || {})[0] || "";
</script>

<template>
  <div class="p-1 sm:p-3 lg:p-5 space-y-5">
    <UiPageHeader :title="$t('social.list.title')" :subtitle="$t('social.list.subtitle')">
      <template #actions>
        <div class="flex items-center gap-2 w-full sm:w-auto">
          <UiButton v-if="can('social-create')" :icon="Plus" @click="openNew">{{ $t("social.list.new") }}</UiButton>
          <UiButton v-if="can('social-create')" variant="secondary" :icon="FileSpreadsheet" @click="importOpen = true">{{ $t("social.import.button") }}</UiButton>
          <RouterLink
            v-if="can('social-setting')"
            :to="{ name: 'admin.social.settings' }"
            :title="$t('social.settings.title')"
            :aria-label="$t('social.settings.title')"
            class="ui-press ml-auto sm:ml-0 shrink-0 w-8 h-8 inline-flex items-center justify-center rounded-full border bg-ui-surface text-ui-muted border-ui-line hover:bg-ui-hover hover:text-ui-ink"
          >
            <Settings class="w-4 h-4" />
          </RouterLink>
        </div>
      </template>
    </UiPageHeader>

    <UiAlert v-if="settings && !settings.connected" tone="warn" :title="$t('social.list.notConnectedTitle')">
      {{ can("social-setting") ? $t("social.list.notConnectedAdmin") : $t("social.list.notConnected") }}
      <RouterLink v-if="can('social-setting')" :to="{ name: 'admin.social.settings' }" class="font-medium underline underline-offset-2">{{ $t("social.list.openSettings") }}</RouterLink>
    </UiAlert>

    <UiAlert v-if="settings?.queue_sync" tone="warn" :title="$t('social.list.queueSyncTitle')">
      {{ $t("social.list.queueSync") }}
    </UiAlert>

    <section class="bg-ui-surface border border-ui-line rounded-ui-card min-w-0 overflow-hidden">
      <div class="px-4 sm:px-5 py-3.5 flex flex-col md:flex-row md:items-center gap-3 border-b border-ui-line">
        <UiChips v-model="list.status" :options="statusChips" size="sm" class="min-w-0 md:flex-1" />
        <div class="grid grid-cols-[1fr_auto] md:flex gap-2">
          <UiInput v-model="searchInput" :icon="Search" :placeholder="$t('social.list.searchPlaceholder')" class="md:w-[240px]" />
          <UiSelect v-model="list.format" :options="formatFilterOptions" class="w-[150px]" :aria-label="$t('social.compose.format')" />
        </div>
      </div>

      <UiTable :columns="columns" :rows="rows" :meta="posts.meta" :loading="!loaded" :numbered="false" clickable @row-click="openPost">
        <template #cell-post="{ row }">
          <div class="flex items-center gap-3 min-w-0">
            <div class="relative shrink-0">
              <img v-if="firstPreview(row)" :src="firstPreview(row)" alt="" loading="lazy" referrerpolicy="no-referrer" @error="(e) => (e.target.style.opacity = 0)" class="w-12 h-12 rounded-ui-control object-cover border border-ui-line bg-ui-subtle" />
              <span v-else class="w-12 h-12 rounded-ui-control bg-ui-subtle border border-ui-line inline-flex items-center justify-center"><ImageOff class="w-4 h-4 text-ui-faint" /></span>
              <span v-if="row.format === 'reels'" class="absolute bottom-0.5 right-0.5 w-4 h-4 rounded bg-black/60 text-white inline-flex items-center justify-center"><Film class="w-2.5 h-2.5" /></span>
            </div>
            <div class="min-w-0">
              <p v-if="row.title" class="text-ui-small font-medium text-ui-ink truncate max-w-[420px]">{{ row.title }}</p>
              <p class="text-ui-cap text-ui-muted line-clamp-1 max-w-[420px] break-words">{{ row.caption || row.link || "—" }}</p>
              <UiBadge tone="outline" class="mt-1">{{ socialFormatLabel(row) }}</UiBadge>
            </div>
          </div>
        </template>
        <template #cell-targets="{ row }">
          <div class="flex items-center gap-1.5">
            <component
              :is="row.fb_permalink ? 'a' : 'span'"
              v-if="row.targets.includes('facebook')"
              :href="row.fb_permalink || undefined"
              target="_blank"
              rel="noopener"
              :title="row.fb_permalink ? $t('social.list.openFacebook') : 'Facebook'"
              class="w-7 h-7 inline-flex items-center justify-center rounded-full border border-ui-line"
              :class="row.fb_post_id ? 'text-[#1877F2] hover:bg-ui-hover' : 'text-ui-faint'"
              @click.stop
            ><Facebook class="w-3.5 h-3.5" /></component>
            <component
              :is="row.ig_permalink ? 'a' : 'span'"
              v-if="row.targets.includes('instagram')"
              :href="row.ig_permalink || undefined"
              target="_blank"
              rel="noopener"
              :title="row.ig_permalink ? $t('social.list.openInstagram') : 'Instagram'"
              class="w-7 h-7 inline-flex items-center justify-center rounded-full border border-ui-line"
              :class="row.ig_media_id ? 'text-[#E1306C] hover:bg-ui-hover' : 'text-ui-faint'"
              @click.stop
            ><Instagram class="w-3.5 h-3.5" /></component>
          </div>
        </template>
        <template #cell-status="{ row }">
          <UiBadge :tone="socialStatusTone(row.status)" dot>{{ $t(`social.status.${row.status}`) }}</UiBadge>
          <SocialPublishProgress v-if="row.status === 'publishing'" :post="row" class="mt-2" />
          <p v-else-if="firstError(row)" class="text-ui-cap text-ui-bad mt-1 line-clamp-2 max-w-[260px]" :title="firstError(row)">{{ firstError(row) }}</p>
        </template>
        <template #cell-when="{ row }">
          <p class="text-ui-cap text-ui-muted">{{ socialWhen(row).label }}</p>
          <p class="text-ui-small tabular-nums whitespace-nowrap">{{ socialWhen(row).value }}</p>
        </template>
        <template #cell-actions="{ row }">
          <div class="flex items-center justify-end gap-0.5" @click.stop>
            <button v-if="canRetry(row)" type="button" :title="retryLabel(row)" :disabled="busy.has(row.id)" class="ui-press w-8 h-8 inline-flex items-center justify-center rounded-ui-control text-ui-muted hover:bg-ui-accent-soft hover:text-ui-accent disabled:opacity-50" @click="publishNow(row)">
              <RotateCcw v-if="['failed', 'partial'].includes(row.status)" class="w-4 h-4" /><Send v-else class="w-4 h-4" />
            </button>
            <button type="button" :title="row.editable && can('social-edit') ? $t('social.list.edit') : $t('social.list.view')" class="ui-press w-8 h-8 inline-flex items-center justify-center rounded-ui-control text-ui-muted hover:bg-ui-hover hover:text-ui-ink" @click="openPost(row)">
              <Edit v-if="row.editable && can('social-edit')" class="w-4 h-4" /><Eye v-else class="w-4 h-4" />
            </button>
            <button v-if="can('social-delete') && row.status !== 'publishing'" type="button" :title="$t('social.list.delete')" class="ui-press w-8 h-8 inline-flex items-center justify-center rounded-ui-control text-ui-muted hover:bg-ui-bad-soft hover:text-ui-bad" @click="removePost(row)"><Trash2 class="w-4 h-4" /></button>
          </div>
        </template>
        <template #mobile="{ row }">
          <div class="flex items-start gap-3 px-4 py-3.5 active:bg-ui-hover" @click="openPost(row)">
            <img v-if="firstPreview(row)" :src="firstPreview(row)" alt="" loading="lazy" referrerpolicy="no-referrer" @error="(e) => (e.target.style.opacity = 0)" class="w-14 h-14 rounded-ui-control object-cover border border-ui-line shrink-0 bg-ui-subtle" />
            <span v-else class="w-14 h-14 rounded-ui-control bg-ui-subtle border border-ui-line inline-flex items-center justify-center shrink-0"><ImageOff class="w-4 h-4 text-ui-faint" /></span>
            <div class="flex-1 min-w-0 space-y-1.5">
              <p v-if="row.title" class="text-ui-small font-medium text-ui-ink break-words">{{ row.title }}</p>
              <p class="text-ui-cap text-ui-muted line-clamp-2 break-words">{{ row.caption || row.link || "—" }}</p>
              <div class="flex flex-wrap items-center gap-2">
                <UiBadge :tone="socialStatusTone(row.status)" dot>{{ $t(`social.status.${row.status}`) }}</UiBadge>
                <UiBadge tone="outline">{{ socialFormatLabel(row) }}</UiBadge>
                <Facebook v-if="row.targets.includes('facebook')" class="w-3.5 h-3.5" :class="row.fb_post_id ? 'text-[#1877F2]' : 'text-ui-faint'" />
                <Instagram v-if="row.targets.includes('instagram')" class="w-3.5 h-3.5" :class="row.ig_media_id ? 'text-[#E1306C]' : 'text-ui-faint'" />
                <span class="text-ui-cap text-ui-muted">{{ socialWhen(row).label }} {{ socialWhen(row).value }}</span>
              </div>
              <SocialPublishProgress v-if="row.status === 'publishing'" :post="row" />
              <p v-else-if="firstError(row)" class="text-ui-cap text-ui-bad line-clamp-2">{{ firstError(row) }}</p>
              <div v-if="canRetry(row) || can('social-delete')" class="flex flex-wrap gap-2" @click.stop>
                <UiButton v-if="canRetry(row)" size="sm" variant="secondary" :icon="['failed', 'partial'].includes(row.status) ? RotateCcw : Send" :loading="busy.has(row.id)" @click="publishNow(row)">{{ retryLabel(row) }}</UiButton>
                <UiButton v-if="row.fb_permalink" size="sm" variant="secondary" :icon="Facebook" :href="row.fb_permalink" target="_blank" rel="noopener">{{ $t("social.list.facebookShort") }}</UiButton>
                <UiButton v-if="row.ig_permalink" size="sm" variant="secondary" :icon="Instagram" :href="row.ig_permalink" target="_blank" rel="noopener">{{ $t("social.list.instagramShort") }}</UiButton>
                <UiButton v-if="can('social-delete') && row.status !== 'publishing'" size="sm" variant="ghost" :icon="Trash2" class="text-ui-bad hover:bg-ui-bad-soft" @click="removePost(row)">{{ $t("social.list.delete") }}</UiButton>
              </div>
            </div>
          </div>
        </template>
        <template #empty>
          <UiEmpty :icon="Share2" :title="$t('social.list.empty')" :message="$t('social.list.emptyHint')" compact>
            <UiButton v-if="can('social-create')" size="sm" :icon="Plus" @click="openNew">{{ $t("social.list.new") }}</UiButton>
          </UiEmpty>
        </template>
      </UiTable>

      <div v-if="posts.meta.last_page > 1" class="border-t border-ui-line px-4 sm:px-5 py-3">
        <UiPagination :meta="posts.meta" :item-label="$t('social.list.itemLabel')" :disabled="store.loading" @change="(p) => (list.page = p)" />
      </div>
    </section>

    <SocialPostDrawer v-model:open="drawerOpen" :post="editing" :settings="settings" @saved="load" />
    <SocialImportModal v-model:open="importOpen" @imported="load" />
  </div>
</template>
