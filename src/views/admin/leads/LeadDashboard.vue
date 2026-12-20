<script setup>
import { ref, computed, watch, onMounted } from "vue";
import { storeToRefs } from "pinia";
import { useI18n } from "vue-i18n";
import { debounce } from "lodash-es";
import { Search, SearchX, MessageCircle, ExternalLink, Edit, Trash2, Handshake, Star, X, Pencil, Upload, Download, Mail, MailSearch, Trash, CalendarClock, Plus } from "lucide-vue-next";
import { UiPageHeader, UiButton, UiInput, UiSelect, UiTable, UiBadge, UiEmpty, UiPagination, UiStatusSelect } from "@/components/ui";
import LeadTabs from "@/components/admin/leads/LeadTabs.vue";
import LeadEditDrawer from "@/components/admin/leads/LeadEditDrawer.vue";
import LeadBulkEditModal from "@/components/admin/leads/LeadBulkEditModal.vue";
import LeadConvertModal from "@/components/admin/leads/LeadConvertModal.vue";
import LeadImportModal from "@/components/admin/leads/LeadImportModal.vue";
import LeadWeeklyTargets from "@/components/admin/leads/LeadWeeklyTargets.vue";
import LeadLostModal from "@/components/admin/leads/LeadLostModal.vue";
import LeadCreateModal from "@/components/admin/leads/LeadCreateModal.vue";
import { leadStatusOptions, whatsappUrl, mailtoUrl, websiteBadge, statusChanged, leadSourceOptions, lostReasonOptions, lostReasonLabel } from "@/components/admin/leads/leadStatus";
import { useLeadStore } from "@/stores/lead";
import { useAlertModalStore } from "@/stores/alertModal";
import { useToastStore } from "@/stores/toast";
import { useListState } from "@/composables/useListState";
import { useStaleFetch } from "@/composables/useStaleFetch";
import { useRoute, useRouter } from "vue-router";
import { optimistic } from "@/utils/optimistic";
import { errorMessage } from "@/helpers/errorHelper";
import { can } from "@/helpers/permissionHelper";

const { t } = useI18n();
const store = useLeadStore();
const { leadsData, filterOptions } = storeToRefs(store);
const alertModal = useAlertModalStore();
const toast = useToastStore();

const list = useListState("leads", { search: "", status: "", category: "", location: "", source: "", lost_reason: "", has_website: "", has_email: "", new_days: "", page: 1, per_page: 25 });
const params = computed(() => ({ ...list }));

let listShown = false;
const { loading, refreshing, refresh } = useStaleFetch(
  async () => {
    await store.fetchLeadsPaginated(params.value);
    listShown = true;
  },
  { key: () => ["leads", params.value], hasData: () => listShown || leadsData.value.items.length > 0 }
);

onMounted(() => store.fetchFilterOptions());

const searchInput = ref(list.search);
const applySearch = debounce((v) => (list.search = v || ""), 300);
watch(searchInput, (v) => applySearch(v));

// --- Filters ---------------------------------------------------------------
const statusOptions = computed(() => leadStatusOptions());
const statusFilterOptions = computed(() => [{ value: "", label: t("leads.list.allStatuses") }, ...statusOptions.value]);
const categoryFilterOptions = computed(() => [{ value: "", label: t("leads.list.allCategories") }, ...filterOptions.value.categories.map((c) => ({ value: c, label: c }))]);
const locationFilterOptions = computed(() => [{ value: "", label: t("leads.list.allLocations") }, ...filterOptions.value.locations.map((l) => ({ value: l, label: l }))]);
const sourceFilterOptions = computed(() => [{ value: "", label: t("leads.list.allSources") }, ...leadSourceOptions(filterOptions.value.sources)]);
const lostFilterOptions = computed(() => [{ value: "", label: t("leads.list.allLostReasons") }, ...lostReasonOptions(filterOptions.value.lost_reasons)]);
// The lost-reason filter only means something on "Tidak tertarik".
watch(
  () => list.status,
  (s) => s !== "not_interested" && list.lost_reason && (list.lost_reason = "")
);
const websiteFilterOptions = computed(() => [
  { value: "", label: t("leads.list.websiteAny") },
  { value: "0", label: t("leads.list.websiteNo") },
  { value: "1", label: t("leads.list.websiteYes") },
]);
const emailFilterOptions = computed(() => [
  { value: "", label: t("leads.list.emailAny") },
  { value: "1", label: t("leads.list.emailYes") },
  { value: "0", label: t("leads.list.emailNo") },
]);
const newFilterOptions = computed(() => [
  { value: "", label: t("leads.list.newAny") },
  { value: "7", label: t("leads.list.new7") },
  { value: "30", label: t("leads.list.new30") },
]);

// --- Selection (bulk edit / delete) -----------------------------------------
const selected = ref(new Set());
const rows = computed(() => leadsData.value.items);
const selectedIds = computed(() => [...selected.value]);
const pageAllSelected = computed(() => rows.value.length > 0 && rows.value.every((r) => selected.value.has(r.id)));
const pageSomeSelected = computed(() => !pageAllSelected.value && rows.value.some((r) => selected.value.has(r.id)));

function toggle(id) {
  const next = new Set(selected.value);
  next.has(id) ? next.delete(id) : next.add(id);
  selected.value = next;
}
function togglePage() {
  const next = new Set(selected.value);
  if (pageAllSelected.value) rows.value.forEach((r) => next.delete(r.id));
  else rows.value.forEach((r) => next.add(r.id));
  selected.value = next;
}
const clearSelection = () => (selected.value = new Set());

// Filters change what is visible: drop a selection the user can no longer see.
watch(
  () => [list.search, list.status, list.category, list.location, list.has_website, list.has_email, list.new_days],
  clearSelection
);

const columns = computed(() => [
  { key: "select", label: "", width: 40 },
  { key: "name", label: t("leads.fields.name") },
  { key: "contact", label: t("leads.fields.contact") },
  { key: "reviews", label: t("leads.fields.reviews"), align: "right", width: 100 },
  { key: "status", label: t("leads.fields.status"), width: 190 },
  { key: "actions", label: "", align: "right", width: 200 },
]);

// --- Export ---------------------------------------------------------------------
const exporting = ref(false);
async function exportLeads(ids = []) {
  exporting.value = true;
  try {
    await store.exportLeads(params.value, ids);
  } catch (err) {
    toast.error(t("leads.export.failed"), errorMessage(err, ""));
  } finally {
    exporting.value = false;
  }
}

// --- Row actions --------------------------------------------------------------
const editing = ref(null);
const drawerOpen = ref(false);
const converting = ref(null);
const convertOpen = ref(false);

function openEdit(lead) {
  editing.value = lead;
  drawerOpen.value = true;
}

// --- Add a lead by hand (Instagram DM, WhatsApp, referral, event) --------------
const createOpen = ref(false);
function onCreated(lead) {
  store.fetchFilterOptions();
  refresh({ force: true });
  weeklyTargets.value?.reload();
  openEdit(lead); // straight on to logging the conversation
}

// ?lead=ID (e.g. from a website screening) opens that lead.
const route = useRoute();
const router = useRouter();
watch(
  () => route.query.lead,
  async (id) => {
    if (!id) return;
    try {
      openEdit(await store.fetchLead(id));
    } catch (err) {
      toast.error(t("common.toast.error"), errorMessage(err, ""));
    }
    router.replace({ query: { ...route.query, lead: undefined } });
  },
  { immediate: true }
);
function openConvert(lead) {
  converting.value = lead;
  drawerOpen.value = false;
  convertOpen.value = true;
}

async function changeStatus(lead, status, extra = {}) {
  if (status === lead.status) return;
  // Lost: ask why first (optional), the change waits for the answer.
  if (status === "not_interested" && !lostAsk.value.open) {
    lostAsk.value = { open: true, lead, saving: false };
    return;
  }
  const previous = { status: lead.status, status_changed_at: lead.status_changed_at, lost_reason: lead.lost_reason, lost_note: lead.lost_note };
  await optimistic({
    apply: () => {
      Object.assign(lead, { status, status_changed_at: new Date().toISOString(), ...(status === "not_interested" ? extra : { lost_reason: null, lost_note: null }) });
      return () => Object.assign(lead, previous);
    },
    request: () => store.updateLead(lead.id, { status, ...extra }),
    success: t("leads.list.statusUpdated"),
  });
}

const lostAsk = ref({ open: false, lead: null, saving: false });
async function confirmLost(reason) {
  lostAsk.value.saving = true;
  try {
    await changeStatus(lostAsk.value.lead, "not_interested", reason);
    if (reason.lost_reason) store.fetchFilterOptions();
  } finally {
    lostAsk.value = { open: false, lead: null, saving: false };
  }
}

async function removeLead(lead) {
  const ok = await alertModal.confirm(t("leads.list.deleteConfirm", { name: lead.name }), { type: "danger", confirmText: t("common.actions.delete") });
  if (!ok) return;
  try {
    await store.deleteLead(lead.id);
    if (selected.value.has(lead.id)) toggle(lead.id);
    toast.success(t("leads.list.deleted"));
    afterRemoval();
  } catch (err) {
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  }
}

// --- Bulk actions -------------------------------------------------------------
// Schedule the due sequence step for selected "Sudah dihubungi" leads
// without a follow-up (e.g. status changed by hand, no contact logged).
const scheduling = ref(false);
async function bulkScheduleFollowUps() {
  scheduling.value = true;
  try {
    const { scheduled, skipped } = await store.bulkScheduleFollowUps(selectedIds.value);
    const notes = [
      skipped.has_follow_up && t("leads.followUps.skippedPlanned", { count: skipped.has_follow_up }),
      skipped.not_contacted && t("leads.followUps.skippedStatus", { count: skipped.not_contacted }),
      skipped.sequence_done && t("leads.followUps.skippedDone", { count: skipped.sequence_done }),
    ].filter(Boolean);
    const title = scheduled ? t("leads.followUps.scheduled", { count: scheduled }, scheduled) : t("leads.followUps.none");
    scheduled ? toast.success(title, notes.join(" · ")) : toast.info(title, notes.join(" · "));
    if (scheduled) clearSelection();
  } catch (err) {
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  } finally {
    scheduling.value = false;
  }
}

async function bulkFindEmails() {
  try {
    const queued = await store.findEmails(selectedIds.value);
    toast.success(queued ? t("leads.email.queued", { count: queued }) : t("leads.email.nothingToScan"), queued ? t("leads.email.queuedHint") : "");
    clearSelection();
  } catch (err) {
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  }
}

const bulkOpen = ref(false);
const bulkSaving = ref(false);

async function bulkEdit(data) {
  bulkSaving.value = true;
  try {
    const count = await store.bulkUpdate(selectedIds.value, data);
    toast.success(t("leads.bulk.updated", { count }));
    bulkOpen.value = false;
    clearSelection();
    store.fetchFilterOptions();
    refresh({ force: true });
  } catch (err) {
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  } finally {
    bulkSaving.value = false;
  }
}

async function bulkDelete() {
  const count = selectedIds.value.length;
  const ok = await alertModal.confirm(t("leads.bulk.deleteConfirm", { count }), { type: "danger", confirmText: t("common.actions.delete") });
  if (!ok) return;
  try {
    const deleted = await store.bulkDelete(selectedIds.value);
    toast.success(t("leads.bulk.deleted", { count: deleted }));
    clearSelection();
    afterRemoval();
  } catch (err) {
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  }
}

// The store already dropped the removed rows: step back a page when this
// one emptied, otherwise refetch to pull the next rows up.
function afterRemoval() {
  if (rows.value.length === 0 && list.page > 1) list.page--;
  else refresh({ force: true });
}

const weeklyTargets = ref(null);
const onSaved = () => {
  store.fetchFilterOptions();
  weeklyTargets.value?.reload();
};

// --- Delete every lead (e.g. before re-uploading a fresh CSV) -----------------
const deletingAll = ref(false);
async function deleteAllLeads() {
  const total = leadsData.value.meta.total || 0;
  const ok = await alertModal.confirm(t("leads.deleteAll.confirm", { total }), { type: "danger", confirmText: t("leads.deleteAll.submit") });
  if (!ok) return;
  deletingAll.value = true;
  try {
    const deleted = await store.deleteAll();
    toast.success(t("leads.deleteAll.done", { count: deleted }), t("leads.deleteAll.doneHint"));
    clearSelection();
    list.page = 1;
    store.fetchFilterOptions();
    refresh({ force: true });
  } catch (err) {
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  } finally {
    deletingAll.value = false;
  }
}

// --- CSV upload (output of the jcd-leads-finder tool) -------------------------
const importOpen = ref(false);
function onImported() {
  store.fetchFilterOptions();
  refresh({ force: true });
}
</script>

<template>
  <div class="p-1 sm:p-3 lg:p-5 space-y-5">
    <UiPageHeader :title="$t('leads.list.title')" :subtitle="$t('leads.list.subtitle')">
      <template #actions>
        <div class="flex flex-wrap items-center gap-2">
          <LeadTabs />
          <UiButton v-if="can('leads-edit')" :icon="Plus" @click="createOpen = true">{{ $t("leads.create.button") }}</UiButton>
          <UiButton v-if="can('leads-search')" variant="secondary" :icon="Upload" @click="importOpen = true">{{ $t("leads.import.button") }}</UiButton>
          <UiButton variant="secondary" :icon="Download" :loading="exporting" :disabled="!leadsData.meta.total" :title="$t('leads.export.hint')" @click="exportLeads()">{{ $t("leads.export.button") }}</UiButton>
          <UiButton v-if="can('leads-delete') && leadsData.meta.total > 0" variant="ghost" :icon="Trash" :loading="deletingAll" class="text-ui-bad hover:bg-ui-bad-soft" @click="deleteAllLeads">{{ $t("leads.deleteAll.button") }}</UiButton>
        </div>
      </template>
    </UiPageHeader>

    <LeadWeeklyTargets ref="weeklyTargets" />

    <section class="bg-ui-surface border border-ui-line rounded-ui-card min-w-0 overflow-hidden">
      <div class="px-4 sm:px-5 py-3.5 grid grid-cols-2 md:flex md:flex-wrap md:items-center gap-2 border-b border-ui-line">
        <UiInput v-model="searchInput" :icon="Search" :placeholder="$t('leads.list.searchPlaceholder')" class="col-span-2 md:flex-1 md:min-w-[240px] md:max-w-[340px]" />
        <UiSelect v-model="list.status" :options="statusFilterOptions" class="md:w-[170px]" :aria-label="$t('leads.fields.status')" />
        <UiSelect v-model="list.has_website" :options="websiteFilterOptions" class="md:w-[160px]" :aria-label="$t('leads.fields.website')" />
        <UiSelect v-model="list.category" :options="categoryFilterOptions" class="md:w-[180px]" :aria-label="$t('leads.fields.category')" />
        <UiSelect v-model="list.location" :options="locationFilterOptions" class="md:w-[170px]" :aria-label="$t('leads.fields.location')" />
        <UiSelect v-model="list.source" :options="sourceFilterOptions" class="md:w-[170px]" :aria-label="$t('leads.fields.source')" />
        <UiSelect v-if="list.status === 'not_interested'" v-model="list.lost_reason" :options="lostFilterOptions" class="md:w-[180px]" :aria-label="$t('leads.lost.reason')" />
        <UiSelect v-model="list.has_email" :options="emailFilterOptions" class="md:w-[150px]" :aria-label="$t('leads.fields.email')" />
        <UiSelect v-model="list.new_days" :options="newFilterOptions" class="md:w-[150px]" :aria-label="$t('leads.fields.firstSeen')" />
      </div>

      <!-- Bulk bar -->
      <div v-if="can('leads-edit') || can('leads-delete')" class="px-4 sm:px-5 py-2.5 flex flex-wrap items-center gap-3 border-b border-ui-line bg-ui-subtle/40">
        <label class="inline-flex items-center gap-2 text-ui-small text-ui-muted cursor-pointer select-none">
          <input type="checkbox" class="w-4 h-4 accent-[rgb(var(--ui-ink))]" :checked="pageAllSelected" :indeterminate.prop="pageSomeSelected" :disabled="!rows.length" @change="togglePage" />
          {{ $t("leads.bulk.selectPage") }}
        </label>
        <template v-if="selectedIds.length">
          <span class="text-ui-small font-medium text-ui-ink">{{ $t("leads.bulk.selected", { count: selectedIds.length }) }}</span>
          <div class="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:ml-auto">
            <UiButton v-if="can('leads-edit')" size="sm" variant="secondary" :icon="Pencil" @click="bulkOpen = true">{{ $t("leads.bulk.edit") }}</UiButton>
            <UiButton v-if="can('leads-edit')" size="sm" variant="secondary" :icon="CalendarClock" :loading="scheduling" :title="$t('leads.followUps.hint')" @click="bulkScheduleFollowUps">{{ $t("leads.followUps.button") }}</UiButton>
            <UiButton v-if="can('leads-search')" size="sm" variant="secondary" :icon="MailSearch" @click="bulkFindEmails">{{ $t("leads.email.findSelected") }}</UiButton>
            <UiButton size="sm" variant="secondary" :icon="Download" :loading="exporting" @click="exportLeads(selectedIds)">{{ $t("leads.export.selected") }}</UiButton>
            <UiButton v-if="can('leads-delete')" size="sm" variant="danger" :icon="Trash2" @click="bulkDelete">{{ $t("leads.bulk.delete") }}</UiButton>
            <UiButton size="sm" variant="ghost" :icon="X" @click="clearSelection">{{ $t("leads.bulk.clear") }}</UiButton>
          </div>
        </template>
      </div>

      <UiTable
        :columns="columns"
        :rows="rows"
        :meta="leadsData.meta"
        :loading="loading"
        :skeleton-rows="8"
        :numbered="false"
        :class="refreshing ? 'opacity-60 transition-opacity' : 'transition-opacity'"
        clickable
        @row-click="openEdit"
      >
        <template #cell-select="{ row }">
          <input type="checkbox" class="w-4 h-4 accent-[rgb(var(--ui-ink))]" :checked="selected.has(row.id)" :aria-label="row.name" @click.stop @change="toggle(row.id)" />
        </template>
        <template #cell-name="{ row }">
          <div class="min-w-0">
            <p class="font-medium text-ui-ink truncate max-w-[360px]">{{ row.name }}</p>
            <p class="text-ui-cap text-ui-muted truncate max-w-[360px]">{{ [row.category, row.location].filter(Boolean).join(" · ") }}</p>
            <div class="flex items-center gap-1.5 mt-1">
              <UiBadge v-if="websiteBadge(row)" :tone="websiteBadge(row).tone" dot>{{ websiteBadge(row).label }}</UiBadge>
              <UiBadge v-if="row.client" tone="accent"><Handshake class="w-3 h-3 mr-1 inline" />{{ $t("leads.list.converted") }}</UiBadge>
            </div>
          </div>
        </template>
        <template #cell-contact="{ row }">
          <p v-if="row.contact_name" class="text-ui-small font-medium text-ui-ink truncate max-w-[220px]">{{ row.contact_name }}<span v-if="row.contact_role" class="font-normal text-ui-muted"> · {{ row.contact_role }}</span></p>
          <p class="text-ui-small tabular-nums">{{ row.phone || "—" }}</p>
          <p v-if="row.email" class="text-ui-cap text-ui-muted truncate max-w-[220px]">{{ row.email }}</p>
        </template>
        <template #cell-reviews="{ row }">
          <span class="inline-flex items-center gap-1 text-ui-small tabular-nums">
            <Star v-if="row.rating" class="w-3.5 h-3.5 text-ui-warn" />{{ row.rating || "—" }}
            <span class="text-ui-muted">({{ row.review_count }})</span>
          </span>
        </template>
        <template #cell-status="{ row }">
          <div @click.stop>
            <UiStatusSelect v-if="can('leads-edit')" :model-value="row.status" :options="statusOptions" :label="$t('leads.fields.status')" @change="(v) => changeStatus(row, v)" />
            <UiBadge v-else>{{ $t(`leads.status.${row.status}`) }}</UiBadge>
            <p v-if="statusChanged(row)" class="text-ui-cap text-ui-faint mt-1 whitespace-nowrap" :title="statusChanged(row).title">{{ statusChanged(row).label }}</p>
            <p v-if="row.status === 'not_interested' && row.lost_reason" class="text-ui-cap text-ui-muted mt-0.5 max-w-[180px] truncate" :title="row.lost_note || ''">{{ lostReasonLabel(row.lost_reason) }}</p>
          </div>
        </template>
        <template #cell-actions="{ row }">
          <div class="flex items-center justify-end gap-0.5" @click.stop>
            <a v-if="whatsappUrl(row)" :href="whatsappUrl(row)" target="_blank" rel="noopener" :title="$t('leads.list.whatsapp')" class="ui-press w-8 h-8 inline-flex items-center justify-center rounded-ui-control text-ui-muted hover:bg-ui-ok-soft hover:text-ui-ok"><MessageCircle class="w-4 h-4" /></a>
            <a v-if="mailtoUrl(row)" :href="mailtoUrl(row)" :title="$t('leads.list.email')" class="ui-press w-8 h-8 inline-flex items-center justify-center rounded-ui-control text-ui-muted hover:bg-ui-info-soft hover:text-ui-info"><Mail class="w-4 h-4" /></a>
            <a v-if="row.maps_url" :href="row.maps_url" target="_blank" rel="noopener" :title="$t('leads.list.openMaps')" class="ui-press w-8 h-8 inline-flex items-center justify-center rounded-ui-control text-ui-muted hover:bg-ui-hover hover:text-ui-ink"><ExternalLink class="w-4 h-4" /></a>
            <button v-if="can('leads-convert') && !row.client_id" type="button" :title="$t('leads.list.convert')" class="ui-press w-8 h-8 inline-flex items-center justify-center rounded-ui-control text-ui-muted hover:bg-ui-accent-soft hover:text-ui-accent" @click="openConvert(row)"><Handshake class="w-4 h-4" /></button>
            <button type="button" :title="$t('leads.list.edit')" class="ui-press w-8 h-8 inline-flex items-center justify-center rounded-ui-control text-ui-muted hover:bg-ui-hover hover:text-ui-ink" @click="openEdit(row)"><Edit class="w-4 h-4" /></button>
            <button v-if="can('leads-delete')" type="button" :title="$t('leads.list.delete')" class="ui-press w-8 h-8 inline-flex items-center justify-center rounded-ui-control text-ui-muted hover:bg-ui-bad-soft hover:text-ui-bad" @click="removeLead(row)"><Trash2 class="w-4 h-4" /></button>
          </div>
        </template>
        <template #mobile="{ row }">
          <div class="flex items-start gap-3 px-4 py-3.5 active:bg-ui-hover" @click="openEdit(row)">
            <input v-if="can('leads-edit') || can('leads-delete')" type="checkbox" class="w-4 h-4 mt-1 accent-[rgb(var(--ui-ink))]" :checked="selected.has(row.id)" @click.stop @change="toggle(row.id)" />
            <div class="flex-1 min-w-0 space-y-1.5">
              <p class="font-medium text-ui-ink break-words">{{ row.name }}</p>
              <p class="text-ui-cap text-ui-muted break-words">{{ [row.category, row.location].filter(Boolean).join(" · ") }} · {{ row.phone || "—" }}</p>
              <p v-if="row.contact_name" class="text-ui-cap text-ui-ink break-words">{{ row.contact_name }}<span v-if="row.contact_role" class="text-ui-muted"> · {{ row.contact_role }}</span></p>
              <p v-if="row.email" class="text-ui-cap text-ui-muted break-all">{{ row.email }}</p>
              <div class="flex flex-wrap items-center gap-2" @click.stop>
                <UiBadge v-if="websiteBadge(row)" :tone="websiteBadge(row).tone" dot>{{ websiteBadge(row).label }}</UiBadge>
                <UiBadge v-if="row.client" tone="accent"><Handshake class="w-3 h-3 mr-1 inline" />{{ $t("leads.list.converted") }}</UiBadge>
                <UiStatusSelect v-if="can('leads-edit')" :model-value="row.status" :options="statusOptions" :label="$t('leads.fields.status')" @change="(v) => changeStatus(row, v)" />
                <UiButton v-if="whatsappUrl(row)" size="sm" variant="secondary" :icon="MessageCircle" :href="whatsappUrl(row)" target="_blank" rel="noopener">{{ $t("leads.list.whatsapp") }}</UiButton>
                <UiButton v-if="mailtoUrl(row)" size="sm" variant="secondary" :icon="Mail" :href="mailtoUrl(row)">{{ $t("leads.list.email") }}</UiButton>
              </div>
              <p v-if="statusChanged(row)" class="text-ui-cap text-ui-faint" :title="statusChanged(row).title">{{ statusChanged(row).label }}<span v-if="row.status === 'not_interested' && row.lost_reason" class="text-ui-muted"> · {{ lostReasonLabel(row.lost_reason) }}</span></p>
            </div>
          </div>
        </template>
        <template #empty>
          <UiEmpty :icon="SearchX" :title="$t('leads.list.empty')" :message="$t('leads.list.emptyHint')" compact />
        </template>
      </UiTable>

      <div class="border-t border-ui-line px-4 sm:px-5 py-3">
        <UiPagination :meta="leadsData.meta" :item-label="$t('leads.list.itemLabel')" :disabled="loading || refreshing" @change="(p) => (list.page = p)" />
      </div>
    </section>

    <LeadCreateModal v-model:open="createOpen" @created="onCreated" @open-lead="openEdit" />
    <LeadLostModal v-model:open="lostAsk.open" :lead="lostAsk.lead" :used="filterOptions.lost_reasons" :saving="lostAsk.saving" @submit="confirmLost" />
    <LeadEditDrawer v-model:open="drawerOpen" :lead="editing" @saved="onSaved" @convert="openConvert" />
    <LeadConvertModal v-model:open="convertOpen" :lead="converting" />
    <LeadImportModal v-model:open="importOpen" @imported="onImported" />
    <LeadBulkEditModal
      v-model:open="bulkOpen"
      :count="selectedIds.length"
      :saving="bulkSaving"
      :categories="filterOptions.categories"
      :locations="filterOptions.locations"
      :sources="filterOptions.sources"
      :lost-reasons="filterOptions.lost_reasons"
      @submit="bulkEdit"
    />
  </div>
</template>
