<script setup>
import { ref, computed, watch } from "vue";
import { useI18n } from "vue-i18n";
import { FileSpreadsheet, Search, Download } from "lucide-vue-next";
import { UiModal, UiInput, UiButton, UiBadge, UiAlert } from "@/components/ui";
import { useSocialStore } from "@/stores/social";
import { useToastStore } from "@/stores/toast";
import { errorMessage } from "@/helpers/errorHelper";
import { socialStatusTone, socialDateTime } from "./socialStatus";

// One-time import of the old "Content Calendar" Google Sheet. Rows already
// imported are skipped, nothing is scheduled automatically. Each new row has
// a checkbox (all picked by default) so only the wanted rows come over.
const open = defineModel("open", { type: Boolean, default: false });
const emit = defineEmits(["imported"]);
const { t } = useI18n();
const store = useSocialStore();
const toast = useToastStore();

const url = ref("");
const preview = ref(null);
const error = ref("");
const loading = ref(false);
const importing = ref(false);
const result = ref(null);
// Keys of the rows picked for import.
const selected = ref(new Set());

watch(open, (v) => {
  if (v) {
    preview.value = null;
    error.value = "";
    result.value = null;
  }
});

async function loadPreview() {
  error.value = "";
  loading.value = true;
  try {
    preview.value = await store.previewImport(url.value.trim());
    selected.value = new Set(newRows.value.map((r) => r.key));
  } catch (err) {
    preview.value = null;
    error.value = err?.response?.data?.errors?.url?.[0] || errorMessage(err, "");
  } finally {
    loading.value = false;
  }
}

async function runImport() {
  importing.value = true;
  try {
    const res = await store.importSheet(url.value.trim(), [...selected.value]);
    result.value = res.data;
    toast.success(res.message);
    emit("imported");
  } catch (err) {
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  } finally {
    importing.value = false;
  }
}

const rows = computed(() => preview.value?.rows || []);
const newRows = computed(() => rows.value.filter((r) => !r.exists));
const selectedCount = computed(() => newRows.value.filter((r) => selected.value.has(r.key)).length);
const allSelected = computed(() => newRows.value.length > 0 && selectedCount.value === newRows.value.length);

function toggleRow(r) {
  if (r.exists) return;
  const next = new Set(selected.value);
  next.has(r.key) ? next.delete(r.key) : next.add(r.key);
  selected.value = next;
}

// Quick picks: everything, nothing, or only one status (replaces the selection).
function pick(status) {
  selected.value = new Set(newRows.value.filter((r) => status === "all" || r.status === status).map((r) => r.key));
}
const QUICK_PICKS = [
  { value: "all", label: "social.import.pick.all" },
  { value: "draft", label: "social.import.pick.draft" },
  { value: "published", label: "social.import.pick.published" },
  { value: "cancelled", label: "social.import.pick.cancelled" },
  { value: "none", label: "social.import.pick.none" },
];
</script>

<template>
  <UiModal v-model:open="open" size="lg" :title="$t('social.import.title')" :description="$t('social.import.subtitle')">
    <div class="space-y-4">
      <form class="flex flex-col sm:flex-row gap-2" @submit.prevent="loadPreview">
        <UiInput v-model="url" :icon="FileSpreadsheet" placeholder="https://docs.google.com/spreadsheets/d/…" class="flex-1 min-w-0" :error="error" />
        <UiButton type="submit" variant="secondary" :icon="Search" :loading="loading" :disabled="!url.trim()">{{ $t("social.import.check") }}</UiButton>
      </form>
      <p class="text-ui-cap text-ui-muted">{{ $t("social.import.hint") }}</p>

      <UiAlert v-if="result" tone="ok" :title="$t('social.import.doneTitle', { n: result.created })">
        {{ $t("social.import.doneBody", { skipped: result.skipped }) }}
        <ul v-if="result.media_errors?.length" class="mt-2 list-disc pl-5 text-ui-cap text-ui-muted space-y-0.5">
          <li v-for="e in result.media_errors" :key="e">{{ e }}</li>
        </ul>
      </UiAlert>

      <template v-else-if="preview">
        <div class="flex flex-wrap gap-2 text-ui-small">
          <UiBadge tone="neutral">{{ $t("social.import.summary.new", { n: preview.summary.new }) }}</UiBadge>
          <UiBadge tone="ok" dot>{{ $t("social.import.summary.published", { n: preview.summary.published }) }}</UiBadge>
          <UiBadge tone="neutral" dot>{{ $t("social.import.summary.draft", { n: preview.summary.draft }) }}</UiBadge>
          <UiBadge tone="outline" dot>{{ $t("social.import.summary.cancelled", { n: preview.summary.cancelled }) }}</UiBadge>
          <UiBadge v-if="preview.summary.total - preview.summary.new" tone="outline">{{ $t("social.import.summary.existing", { n: preview.summary.total - preview.summary.new }) }}</UiBadge>
        </div>
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <label class="flex items-center gap-2 cursor-pointer text-ui-small font-medium text-ui-ink">
            <input type="checkbox" class="w-4 h-4 rounded accent-[rgb(var(--ui-ink))]" :checked="allSelected" :indeterminate.prop="selectedCount > 0 && !allSelected" :disabled="!newRows.length" @change="pick(allSelected ? 'none' : 'all')" />
            {{ $t("social.import.selected", { n: selectedCount, total: newRows.length }) }}
          </label>
          <div class="flex flex-wrap items-center gap-1 text-ui-cap sm:ml-auto">
            <span class="text-ui-muted mr-0.5">{{ $t("social.import.pick.label") }}</span>
            <button v-for="q in QUICK_PICKS" :key="q.value" type="button" class="px-2 py-0.5 rounded-md border border-ui-line text-ui-text hover:bg-ui-hover" @click="pick(q.value)">{{ $t(q.label) }}</button>
          </div>
        </div>
        <ul class="max-h-[340px] overflow-y-auto divide-y divide-ui-line rounded-ui-card border border-ui-line">
          <li
            v-for="r in rows"
            :key="r.key"
            class="px-3.5 py-2.5 flex items-start gap-3"
            :class="r.exists ? 'opacity-50' : 'cursor-pointer hover:bg-ui-hover'"
            @click="toggleRow(r)"
          >
            <input type="checkbox" class="mt-0.5 w-4 h-4 rounded accent-[rgb(var(--ui-ink))] shrink-0 pointer-events-none" :checked="r.exists || selected.has(r.key)" :disabled="r.exists" tabindex="-1" :aria-label="r.title" />
            <div class="flex-1 min-w-0" :class="!r.exists && !selected.has(r.key) ? 'opacity-50' : ''">
              <p class="text-ui-small font-medium text-ui-ink truncate">{{ r.title }}</p>
              <p class="text-ui-cap text-ui-muted">{{ socialDateTime(r.scheduled_at) }} · {{ r.platform }} · {{ $t(`social.formats.${r.format}`) }}<span v-if="!r.drive_folder_url"> · {{ $t("social.import.noFolder") }}</span></p>
            </div>
            <UiBadge v-if="r.exists" tone="outline">{{ $t("social.import.already") }}</UiBadge>
            <UiBadge v-else :tone="socialStatusTone(r.status)" dot>{{ $t(`social.status.${r.status}`) }}</UiBadge>
          </li>
        </ul>
        <p class="text-ui-cap text-ui-muted">{{ $t("social.import.note") }}</p>
      </template>
    </div>

    <template #footer="{ close }">
      <div class="flex justify-end gap-2 w-full">
        <UiButton variant="secondary" @click="close">{{ result ? $t("social.compose.close") : $t("common.actions.cancel") }}</UiButton>
        <UiButton v-if="preview && !result" :icon="Download" :loading="importing" :disabled="!selectedCount" @click="runImport">{{ $t("social.import.run", { n: selectedCount }) }}</UiButton>
      </div>
    </template>
  </UiModal>
</template>
