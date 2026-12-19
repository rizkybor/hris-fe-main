<script setup>
import { ref, computed, watch, onMounted } from "vue";
import { useI18n } from "vue-i18n";
import { Play, Square, Wallet, ListChecks, Plus, Trash2, Info, MailSearch, MessageSquareText, Gauge } from "lucide-vue-next";
import { UiPageHeader, UiCard, UiStat, UiButton, UiAlert, UiTable, UiBadge, UiEmpty, UiInput, UiSwitch, UiChips, UiSelect } from "@/components/ui";
import LeadTabs from "@/components/admin/leads/LeadTabs.vue";
import LeadApifySettings from "@/components/admin/leads/LeadApifySettings.vue";
import LeadSerperSettings from "@/components/admin/leads/LeadSerperSettings.vue";
import LeadRhythmSettings from "@/components/admin/leads/LeadRhythmSettings.vue";
import LeadTemplateModal from "@/components/admin/leads/LeadTemplateModal.vue";
import { useLeadStore } from "@/stores/lead";
import { useAlertModalStore } from "@/stores/alertModal";
import { useToastStore } from "@/stores/toast";
import { usePolling } from "@/composables/usePolling";
import { errorMessage } from "@/helpers/errorHelper";
import { can } from "@/helpers/permissionHelper";

const { t } = useI18n();
const store = useLeadStore();
const alertModal = useAlertModalStore();
const toast = useToastStore();

// Apify Google Maps Scraper price per scraped place (USD); used only for the
// "will it fit in the free credit" estimate shown before running.
const PRICE_PER_PLACE_USD = 0.004;

// Two search sources, each with its own categories/areas ("niche"):
// Apify = Google Maps (local SMEs), Serper = Google Search (B2B/niche:
// distributors, suppliers) whose free quota is one-time per account.
const NICHE_BY_PROVIDER = { apify: "sme", serper: "b2b" };
const PROVIDER_KEY = "leads-search-provider";
const provider = ref(localStorage.getItem(PROVIDER_KEY) === "serper" ? "serper" : "apify");
watch(provider, (v) => localStorage.setItem(PROVIDER_KEY, v));
const niche = computed(() => NICHE_BY_PROVIDER[provider.value]);
const providerOptions = computed(() => [
  { value: "apify", label: t("leads.provider.apify") },
  { value: "serper", label: t("leads.provider.serper") },
]);

const overview = ref(null);
const runs = ref([]);
const loadingOverview = ref(true);
const starting = ref(false);

async function loadOverview() {
  try {
    overview.value = await store.fetchSearchOverview();
    runs.value = await store.fetchSearchRuns();
  } catch (err) {
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  } finally {
    loadingOverview.value = false;
  }
}

// Poll only while a run is in progress (cheap request, 5s is plenty).
usePolling(() => activeRun.value && loadOverview(), 5000);

const activeRun = computed(() => overview.value?.active_run || null);
// The selected provider's part of the overview (configured, plan, credit/quota).
const plan = computed(() => overview.value?.[provider.value] || null);
const credit = computed(() => (provider.value === "apify" ? plan.value?.credit || null : null));
const serperUsage = computed(() => (provider.value === "serper" ? plan.value?.usage || null : null));
const estimatedCost = computed(() => (provider.value === "apify" && plan.value ? plan.value.max_places_total * PRICE_PER_PLACE_USD : 0));
const overBudget = computed(() =>
  provider.value === "apify" ? !!credit.value && estimatedCost.value > credit.value.remaining : !!serperUsage.value && (plan.value?.queries_total || 0) > serperUsage.value.remaining
);
const canRun = computed(() => can("leads-search") && plan.value?.configured && !activeRun.value && plan.value?.queries_total > 0);

const money = (v) => Number(v || 0).toFixed(2);

async function startSearch() {
  const message =
    provider.value === "serper"
      ? t("leads.serper.runConfirm", { queries: plan.value.queries_total, remaining: serperUsage.value?.remaining ?? 0 })
      : t("leads.search.runConfirm", { queries: plan.value.queries_total, places: plan.value.max_places_total });
  const ok = await alertModal.confirm(message, { confirmText: t("leads.search.run") });
  if (!ok) return;
  starting.value = true;
  try {
    await store.startSearch({ provider: provider.value });
    toast.success(t("leads.search.started"));
    await loadOverview();
  } catch (err) {
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  } finally {
    starting.value = false;
  }
}

async function cancelSearch() {
  const ok = await alertModal.confirm(t("leads.search.cancelConfirm"), { type: "danger", confirmText: t("leads.search.cancel") });
  if (!ok) return;
  try {
    await store.cancelSearch(activeRun.value.id);
    await loadOverview();
  } catch (err) {
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  }
}

// --- Email finder (free: scans the leads' own websites) ---------------------------
const findingEmails = ref(false);
async function findAllEmails() {
  findingEmails.value = true;
  try {
    const queued = await store.findEmails();
    toast.success(queued ? t("leads.email.queued", { count: queued }) : t("leads.email.nothingToScan"), queued ? t("leads.email.queuedHint") : "");
  } catch (err) {
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  } finally {
    findingEmails.value = false;
  }
}

const RUN_TONES = { queued: "neutral", running: "info", succeeded: "ok", stopped: "warn", failed: "bad" };
const runColumns = computed(() => [
  { key: "created_at", label: t("leads.search.columns.date"), width: 150 },
  { key: "provider", label: t("leads.search.columns.source"), width: 130 },
  { key: "status", label: t("leads.search.columns.status"), width: 110 },
  { key: "progress", label: t("leads.search.columns.progress"), align: "right", width: 100 },
  { key: "places_found", label: t("leads.search.columns.found"), align: "right", width: 90 },
  { key: "leads_new", label: t("leads.search.columns.new"), align: "right", width: 80 },
  { key: "by", label: t("leads.search.columns.by"), width: 140 },
  { key: "message", label: t("leads.search.columns.message") },
]);
const providerLabel = (run) => t(`leads.provider.short.${run?.provider === "serper" ? "serper" : "apify"}`);
const fmtDate = (v) => (v ? new Date(v).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }) : "—");

// --- Settings: categories & locations --------------------------------------------
const settings = ref({ categories: [], locations: [] });
const drafts = ref({ categories: { keyword: "", label: "" }, locations: { name: "" } });
const savingTarget = ref(null);
const canSetting = computed(() => can("leads-setting"));
// Only the selected provider's targets (rows saved before the niche column are SME).
const ofNiche = (row) => (row.niche || "sme") === niche.value;
const nicheCategories = computed(() => (settings.value.categories || []).filter(ofNiche));
const nicheLocations = computed(() => (settings.value.locations || []).filter(ofNiche));

// Last saved values, so a blur without changes doesn't save (and toast).
let saved = {};

async function loadSettings() {
  try {
    settings.value = await store.fetchSettings();
    saved = JSON.parse(JSON.stringify(settings.value));
  } catch (err) {
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  }
}

async function saveTarget(kind, item) {
  savingTarget.value = `${kind}-${item.id || "new"}`;
  try {
    await store.saveTarget(kind, item.id ? item : { ...item, niche: niche.value });
    toast.success(t("leads.settings.saved"));
    if (!item.id) drafts.value[kind] = kind === "categories" ? { keyword: "", label: "" } : { name: "" };
    await Promise.all([loadSettings(), loadOverview()]);
  } catch (err) {
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  } finally {
    savingTarget.value = null;
  }
}

function saveField(kind, row, field) {
  const before = saved[kind]?.find((r) => r.id === row.id)?.[field];
  const value = String(row[field] ?? "").trim();
  if (!value || value === before) {
    if (!value) row[field] = before; // empty is not allowed: restore
    return;
  }
  saveTarget(kind, { id: row.id, [field]: value });
}

async function toggleTarget(kind, item, value) {
  await saveTarget(kind, { id: item.id, is_active: value });
}

async function deleteTarget(kind, item) {
  const ok = await alertModal.confirm(t("leads.settings.deleteConfirm", { name: item.label || item.name }), { type: "danger", confirmText: t("common.actions.delete") });
  if (!ok) return;
  try {
    await store.deleteTarget(kind, item.id);
    toast.success(t("leads.settings.deleted"));
    await Promise.all([loadSettings(), loadOverview()]);
  } catch (err) {
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  }
}

// --- Priority rule (report "Prioritas follow-up" + the list's default order) -----------
const priority = ref({ website: "any", contact: "any" });
watch(() => settings.value.priority, (p) => p && (priority.value = { ...p }), { immediate: true });
const priorityWebsiteOptions = computed(() => ["any", "without", "with"].map((v) => ({ value: v, label: t(`leads.priority.website.${v}`) })));
const priorityContactOptions = computed(() => ["any", "phone", "email"].map((v) => ({ value: v, label: t(`leads.priority.contact.${v}`) })));
const savingPriority = ref(false);
async function savePriority() {
  const current = settings.value.priority || {};
  if (current.website === priority.value.website && current.contact === priority.value.contact) return;
  savingPriority.value = true;
  try {
    // Await first: spreading settings before the await could bring back a
    // copy from before the settings finished loading (losing the templates).
    const rule = await store.savePriority(priority.value);
    settings.value = { ...settings.value, priority: rule };
    toast.success(t("leads.priority.saved"));
  } catch (err) {
    priority.value = { ...current };
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  } finally {
    savingPriority.value = false;
  }
}

// --- Message templates (WhatsApp / email) ----------------------------------------------
const TEMPLATE_FIELDS = ["wa_template", "email_subject", "email_template"];
const templates = computed(() => settings.value.message_templates || { defaults: {}, built_in: {}, placeholders: {}, company: "" });
const hasOwnTemplate = (row) => TEMPLATE_FIELDS.some((f) => row[f]);
const templateEdit = ref({ open: false, mode: "category", row: null });
const savingTemplate = ref(false);

const openTemplate = (row = null) => (templateEdit.value = { open: true, mode: row ? "category" : "default", row });
const templateModal = computed(() => {
  const { mode, row } = templateEdit.value;
  return mode === "category"
    ? { title: t("leads.templates.categoryTitle", { name: row?.label || "" }), category: row?.label || "", value: row || {}, fallback: templates.value.defaults }
    : { title: t("leads.templates.defaultTitle"), category: "", value: templates.value.defaults, fallback: templates.value.built_in };
});

async function saveTemplate(values) {
  savingTemplate.value = true;
  try {
    const { mode, row } = templateEdit.value;
    if (mode === "category") await store.saveTarget("categories", { id: row.id, ...values });
    else await store.saveMessageTemplates(values);
    toast.success(t("leads.templates.saved"));
    templateEdit.value.open = false;
    await loadSettings();
  } catch (err) {
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  } finally {
    savingTemplate.value = false;
  }
}

const categoryColumns = computed(() => [
  { key: "label", label: t("leads.settings.label") },
  { key: "keyword", label: t("leads.settings.keyword") },
  { key: "is_active", label: t("leads.settings.active"), width: 80 },
  { key: "actions", label: "", align: "right", width: 92 },
]);
const locationColumns = computed(() => [
  { key: "name", label: t("leads.settings.name") },
  { key: "is_active", label: t("leads.settings.active"), width: 80 },
  { key: "actions", label: "", align: "right", width: 56 },
]);

onMounted(() => Promise.all([loadOverview(), loadSettings()]));
</script>

<template>
  <div class="p-1 sm:p-3 lg:p-5 space-y-5">
    <UiPageHeader :title="$t('leads.search.title')" :subtitle="$t('leads.search.subtitle')">
      <template #actions><LeadTabs /></template>
    </UiPageHeader>

    <!-- Search source: Google Maps (SMEs) or Google Search (B2B/niche) -->
    <UiCard :padded="false">
      <div class="px-5 sm:px-6 py-4 flex flex-col md:flex-row md:items-center gap-3">
        <div class="flex-1 min-w-0">
          <p class="text-ui-small font-medium text-ui-ink">{{ $t("leads.provider.title") }}</p>
          <p class="text-ui-cap text-ui-muted mt-0.5">{{ $t(`leads.provider.hint.${provider}`) }}</p>
        </div>
        <UiChips v-model="provider" :options="providerOptions" class="shrink-0 max-md:[&>button]:flex-1 max-md:[&>button]:justify-center max-sm:[&>button]:px-2 max-sm:[&>button]:text-ui-cap" />
      </div>
    </UiCard>

    <UiAlert v-if="plan && !plan.configured" tone="bad">{{ $t(provider === "serper" ? "leads.serper.notConfiguredAlert" : "leads.search.notConfigured") }}</UiAlert>

    <template v-if="can('leads-setting')">
      <LeadApifySettings v-if="provider === 'apify'" @saved="loadOverview" />
      <LeadSerperSettings v-else @saved="loadOverview" />
      <LeadRhythmSettings />
    </template>

    <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
      <UiStat
        v-if="provider === 'serper'"
        :label="$t('leads.serper.quota')"
        :icon="Gauge"
        :loading="loadingOverview"
        :value="serperUsage ? serperUsage.remaining : $t('leads.search.creditUnknown')"
        :hint="serperUsage ? $t('leads.serper.usage', { used: serperUsage.used, cap: serperUsage.cap }) : ''"
        :tone="serperUsage && serperUsage.remaining < 100 ? 'warn' : ''"
      />
      <UiStat
        v-else
        :label="$t('leads.search.credit')"
        :icon="Wallet"
        :loading="loadingOverview"
        :value="credit ? `$${money(credit.remaining)}` : $t('leads.search.creditUnknown')"
        :hint="credit ? $t('leads.search.creditValue', { remaining: money(credit.remaining), max: money(credit.max) }) : ''"
        :tone="credit && credit.remaining < 0.5 ? 'warn' : ''"
      />
      <UiStat
        :label="$t('leads.search.plan')"
        :icon="ListChecks"
        :loading="loadingOverview"
        :value="plan?.queries_total ?? 0"
        :hint="plan ? $t('leads.search.planValue', { categories: plan.active_categories, locations: plan.active_locations, queries: plan.queries_total }) : ''"
      />
      <UiCard class="flex flex-col justify-center">
        <p class="text-ui-cap text-ui-muted mb-2">
          <template v-if="plan && provider === 'serper'">{{ $t("leads.serper.planNote") }}</template>
          <template v-else-if="plan">{{ $t("leads.search.planPlaces", { places: plan.max_places_total, perSearch: plan.max_places_per_search }) }}</template>
        </p>
        <UiButton v-if="!activeRun" block :icon="Play" :loading="starting" :disabled="!canRun" @click="startSearch">{{ $t("leads.search.run") }}</UiButton>
        <UiButton v-else-if="can('leads-search')" block variant="danger" :icon="Square" @click="cancelSearch">{{ $t("leads.search.cancel") }}</UiButton>
      </UiCard>
    </div>

    <UiAlert v-if="overBudget && !activeRun" tone="warn">
      {{ provider === "serper" ? $t("leads.serper.quotaWarning", { queries: plan?.queries_total ?? 0, remaining: serperUsage?.remaining ?? 0 }) : $t("leads.search.creditWarning", { cost: money(estimatedCost) }) }}
    </UiAlert>

    <UiCard v-if="activeRun" :title="$t('leads.search.running')">
      <div class="space-y-2">
        <div class="h-2 rounded-full bg-ui-subtle overflow-hidden">
          <div class="h-full bg-ui-accent transition-all" :style="{ width: `${(activeRun.queries_done / Math.max(1, activeRun.queries_total)) * 100}%` }"></div>
        </div>
        <p class="text-ui-small text-ui-muted">
          {{ $t("leads.search.progress", { done: activeRun.queries_done, total: activeRun.queries_total, found: activeRun.places_found, new: activeRun.leads_new }) }}
        </p>
        <p v-if="activeRun.status === 'queued'" class="text-ui-cap text-ui-faint flex gap-1.5"><Info class="w-3.5 h-3.5 shrink-0 mt-0.5" />{{ $t("leads.search.workerHint") }}</p>
      </div>
    </UiCard>

    <UiCard v-if="can('leads-search')" :title="$t('leads.email.findAll')" :subtitle="$t('leads.email.findAllHint')">
      <div class="flex flex-col sm:flex-row sm:items-center gap-3">
        <p class="text-ui-cap text-ui-muted flex gap-1.5 flex-1"><Info class="w-3.5 h-3.5 shrink-0 mt-0.5" />{{ $t("leads.email.limitNote") }}</p>
        <UiButton variant="secondary" :icon="MailSearch" :loading="findingEmails" @click="findAllEmails">{{ $t("leads.email.findAll") }}</UiButton>
      </div>
    </UiCard>

    <UiCard :title="$t('leads.search.history')" :padded="false">
      <UiTable :columns="runColumns" :rows="runs" :loading="loadingOverview" :skeleton-rows="3" :numbered="false">
        <template #cell-created_at="{ row }"><span class="text-ui-small tabular-nums">{{ fmtDate(row.created_at) }}</span></template>
        <template #cell-provider="{ row }"><span class="text-ui-small">{{ providerLabel(row) }}</span></template>
        <template #cell-status="{ row }"><UiBadge :tone="RUN_TONES[row.status]" dot>{{ $t(`leads.search.runStatus.${row.status}`) }}</UiBadge></template>
        <template #cell-progress="{ row }"><span class="tabular-nums text-ui-small">{{ row.queries_done }}/{{ row.queries_total }}</span></template>
        <template #cell-by="{ row }"><span class="text-ui-small">{{ row.starter?.name || "—" }}</span></template>
        <template #cell-message="{ row }"><span class="text-ui-small text-ui-muted">{{ row.message || "—" }}</span></template>
        <template #mobile="{ row }">
          <div class="px-4 py-3 space-y-1">
            <div class="flex items-center justify-between gap-3">
              <span class="text-ui-small font-medium text-ui-ink tabular-nums">{{ fmtDate(row.created_at) }}</span>
              <UiBadge :tone="RUN_TONES[row.status]" dot>{{ $t(`leads.search.runStatus.${row.status}`) }}</UiBadge>
            </div>
            <p class="text-ui-cap text-ui-muted">{{ providerLabel(row) }}</p>
            <p class="text-ui-cap text-ui-muted tabular-nums">
              {{ $t("leads.search.columns.progress") }} {{ row.queries_done }}/{{ row.queries_total }} · {{ $t("leads.search.columns.found") }} {{ row.places_found }} · {{ $t("leads.search.columns.new") }} {{ row.leads_new }}
            </p>
            <p v-if="row.starter?.name" class="text-ui-cap text-ui-muted">{{ $t("leads.search.columns.by") }} {{ row.starter.name }}</p>
            <p v-if="row.message" class="text-ui-cap text-ui-muted break-words">{{ row.message }}</p>
          </div>
        </template>
        <template #empty><UiEmpty :title="$t('leads.search.noHistory')" compact /></template>
      </UiTable>
    </UiCard>

    <!-- Which leads count as priority -->
    <UiCard v-if="canSetting" :title="$t('leads.priority.title')" :subtitle="$t('leads.priority.subtitle')">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <UiSelect v-model="priority.website" :options="priorityWebsiteOptions" :label="$t('leads.priority.websiteLabel')" :disabled="savingPriority" @update:model-value="savePriority" />
        <UiSelect v-model="priority.contact" :options="priorityContactOptions" :label="$t('leads.priority.contactLabel')" :disabled="savingPriority" @update:model-value="savePriority" />
      </div>
    </UiCard>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <!-- Categories -->
      <UiCard :title="$t('leads.settings.categories')" :padded="false">
        <!-- Title and the default-template button stack on phones -->
        <template #header>
          <div class="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-start gap-3">
            <div class="flex-1 min-w-0">
              <h3 class="text-ui-h2 text-ui-ink">{{ $t("leads.settings.categories") }}</h3>
              <p class="text-ui-cap text-ui-muted mt-0.5">{{ $t(provider === "serper" ? "leads.serper.categoriesHint" : "leads.settings.categoriesHint") }}</p>
            </div>
            <UiButton v-if="canSetting" size="sm" variant="secondary" class="self-start shrink-0" :icon="MessageSquareText" @click="openTemplate()">{{ $t("leads.templates.defaultButton") }}</UiButton>
          </div>
        </template>
        <form v-if="canSetting" class="px-4 sm:px-5 py-3 grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2 border-b border-ui-line" @submit.prevent="saveTarget('categories', drafts.categories)">
          <UiInput v-model="drafts.categories.label" :placeholder="$t('leads.settings.label')" required />
          <UiInput v-model="drafts.categories.keyword" :placeholder="$t('leads.settings.keyword')" required />
          <UiButton type="submit" :icon="Plus" :loading="savingTarget === 'categories-new'">{{ $t("leads.settings.add") }}</UiButton>
        </form>
        <UiTable :columns="categoryColumns" :rows="nicheCategories" :numbered="false" class="[&>ul]:max-h-[520px] [&>ul]:overflow-y-auto [&>div]:max-h-[520px] [&>div]:overflow-y-auto [&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-10">
          <template #cell-label="{ row }">
            <UiInput v-if="canSetting" v-model="row.label" class="min-w-[140px]" @keydown.enter.prevent="$event.target.blur()" @focusout="saveField('categories', row, 'label')" />
            <span v-else>{{ row.label }}</span>
          </template>
          <template #cell-keyword="{ row }">
            <UiInput v-if="canSetting" v-model="row.keyword" class="min-w-[160px]" @keydown.enter.prevent="$event.target.blur()" @focusout="saveField('categories', row, 'keyword')" />
            <span v-else class="text-ui-muted">{{ row.keyword }}</span>
          </template>
          <template #cell-is_active="{ row }">
            <UiSwitch :model-value="row.is_active" :disabled="!canSetting" :aria-label="$t('leads.settings.active')" @update:model-value="(v) => toggleTarget('categories', row, v)" />
          </template>
          <template #cell-actions="{ row }">
            <div class="inline-flex items-center gap-0.5">
              <button
                v-if="canSetting"
                type="button"
                class="ui-press relative w-8 h-8 inline-flex items-center justify-center rounded-ui-control hover:bg-ui-accent-soft hover:text-ui-accent"
                :class="hasOwnTemplate(row) ? 'text-ui-accent' : 'text-ui-muted'"
                :title="hasOwnTemplate(row) ? $t('leads.templates.ownTemplate') : $t('leads.templates.usesDefault')"
                :aria-label="$t('leads.templates.categoryTitle', { name: row.label })"
                @click="openTemplate(row)"
              >
                <MessageSquareText class="w-4 h-4" />
                <span v-if="hasOwnTemplate(row)" class="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-ui-accent"></span>
              </button>
              <button v-if="canSetting" type="button" class="ui-press w-8 h-8 inline-flex items-center justify-center rounded-ui-control text-ui-muted hover:bg-ui-bad-soft hover:text-ui-bad" @click="deleteTarget('categories', row)"><Trash2 class="w-4 h-4" /></button>
            </div>
          </template>
          <template #mobile="{ row }">
            <div class="px-4 py-3 space-y-2">
              <div v-if="canSetting" class="grid grid-cols-1 gap-2">
                <UiInput v-model="row.label" :placeholder="$t('leads.settings.label')" :aria-label="$t('leads.settings.label')" @keydown.enter.prevent="$event.target.blur()" @focusout="saveField('categories', row, 'label')" />
                <UiInput v-model="row.keyword" :placeholder="$t('leads.settings.keyword')" :aria-label="$t('leads.settings.keyword')" @keydown.enter.prevent="$event.target.blur()" @focusout="saveField('categories', row, 'keyword')" />
              </div>
              <div v-else>
                <p class="text-ui-small font-medium text-ui-ink">{{ row.label }}</p>
                <p class="text-ui-cap text-ui-muted">{{ row.keyword }}</p>
              </div>
              <div class="flex items-center gap-2">
                <UiSwitch :model-value="row.is_active" :disabled="!canSetting" :aria-label="$t('leads.settings.active')" @update:model-value="(v) => toggleTarget('categories', row, v)" />
                <span class="text-ui-cap text-ui-muted">{{ $t("leads.settings.active") }}</span>
                <div v-if="canSetting" class="ml-auto inline-flex items-center gap-1">
                  <button
                    type="button"
                    class="ui-press relative h-9 px-2.5 inline-flex items-center gap-1.5 rounded-ui-control text-ui-cap hover:bg-ui-accent-soft hover:text-ui-accent"
                    :class="hasOwnTemplate(row) ? 'text-ui-accent' : 'text-ui-muted'"
                    :aria-label="$t('leads.templates.categoryTitle', { name: row.label })"
                    @click="openTemplate(row)"
                  >
                    <MessageSquareText class="w-4 h-4" />{{ $t("leads.templates.short") }}
                    <span v-if="hasOwnTemplate(row)" class="w-1.5 h-1.5 rounded-full bg-ui-accent"></span>
                  </button>
                  <button type="button" :aria-label="$t('leads.list.delete')" class="ui-press w-9 h-9 inline-flex items-center justify-center rounded-ui-control text-ui-muted hover:bg-ui-bad-soft hover:text-ui-bad" @click="deleteTarget('categories', row)"><Trash2 class="w-4 h-4" /></button>
                </div>
              </div>
            </div>
          </template>
        </UiTable>
      </UiCard>

      <!-- Locations -->
      <UiCard :title="$t('leads.settings.locations')" :subtitle="$t(provider === 'serper' ? 'leads.serper.locationsHint' : 'leads.settings.locationsHint')" :padded="false">
        <form v-if="canSetting" class="px-4 sm:px-5 py-3 grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2 border-b border-ui-line" @submit.prevent="saveTarget('locations', drafts.locations)">
          <UiInput v-model="drafts.locations.name" :placeholder="$t('leads.settings.name')" required />
          <UiButton type="submit" :icon="Plus" :loading="savingTarget === 'locations-new'">{{ $t("leads.settings.add") }}</UiButton>
        </form>
        <UiTable :columns="locationColumns" :rows="nicheLocations" :numbered="false" class="[&>ul]:max-h-[520px] [&>ul]:overflow-y-auto [&>div]:max-h-[520px] [&>div]:overflow-y-auto [&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-10">
          <template #cell-name="{ row }">
            <UiInput v-if="canSetting" v-model="row.name" @keydown.enter.prevent="$event.target.blur()" @focusout="saveField('locations', row, 'name')" />
            <span v-else>{{ row.name }}</span>
          </template>
          <template #cell-is_active="{ row }">
            <UiSwitch :model-value="row.is_active" :disabled="!canSetting" :aria-label="$t('leads.settings.active')" @update:model-value="(v) => toggleTarget('locations', row, v)" />
          </template>
          <template #cell-actions="{ row }">
            <button v-if="canSetting" type="button" class="ui-press w-8 h-8 inline-flex items-center justify-center rounded-ui-control text-ui-muted hover:bg-ui-bad-soft hover:text-ui-bad" @click="deleteTarget('locations', row)"><Trash2 class="w-4 h-4" /></button>
          </template>
          <template #mobile="{ row }">
            <div class="px-4 py-2.5 flex items-center gap-2">
              <UiInput v-if="canSetting" v-model="row.name" class="flex-1 min-w-0" :aria-label="$t('leads.settings.name')" @keydown.enter.prevent="$event.target.blur()" @focusout="saveField('locations', row, 'name')" />
              <span v-else class="flex-1 min-w-0 text-ui-small text-ui-ink">{{ row.name }}</span>
              <UiSwitch :model-value="row.is_active" :disabled="!canSetting" :aria-label="$t('leads.settings.active')" @update:model-value="(v) => toggleTarget('locations', row, v)" />
              <button v-if="canSetting" type="button" :aria-label="$t('leads.list.delete')" class="ui-press w-9 h-9 shrink-0 inline-flex items-center justify-center rounded-ui-control text-ui-muted hover:bg-ui-bad-soft hover:text-ui-bad" @click="deleteTarget('locations', row)"><Trash2 class="w-4 h-4" /></button>
            </div>
          </template>
        </UiTable>
      </UiCard>
    </div>

    <LeadTemplateModal
      v-model:open="templateEdit.open"
      :mode="templateEdit.mode"
      :title="templateModal.title"
      :category="templateModal.category"
      :value="templateModal.value"
      :fallback="templateModal.fallback"
      :placeholders="templates.placeholders"
      :presets="templates.presets || []"
      :company="templates.company"
      :company-website="templates.company_website"
      :saving="savingTemplate"
      @save="saveTemplate"
    />
  </div>
</template>
