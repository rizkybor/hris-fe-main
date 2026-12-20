<script setup>
import { ref, computed, watch, reactive, defineAsyncComponent } from "vue";
import { storeToRefs } from "pinia";
import { useI18n } from "vue-i18n";
import { Users, GlobeLock, Sparkles, Target, Globe, Handshake, MessageCircle, ExternalLink, Mail } from "lucide-vue-next";
import { UiPageHeader, UiStat, UiCard, UiChips, UiTable, UiEmpty, UiBadge, UiStatusSelect } from "@/components/ui";
import LeadTabs from "@/components/admin/leads/LeadTabs.vue";
import { leadStatusTone, leadStatusOptions, statusChanged, whatsappUrl, mailtoUrl, leadSourceLabel, lostReasonLabel } from "@/components/admin/leads/leadStatus";
import { can } from "@/helpers/permissionHelper";
import { optimistic } from "@/utils/optimistic";
import { useLeadStore } from "@/stores/lead";
import { uiColor, uiChartBase } from "@/utils/uiColor";
import { useScrollLoad } from "@/composables/useScrollLoad";

const VueApexCharts = defineAsyncComponent(() => import("vue3-apexcharts"));

const { t } = useI18n();
const store = useLeadStore();
const { report, loading } = storeToRefs(store);

const days = ref(7);
const periodOptions = computed(() => [
  { value: 7, label: t("leads.report.period7") },
  { value: 30, label: t("leads.report.period30") },
  { value: 90, label: t("leads.report.period90") },
]);
watch(days, (d) => store.fetchReport(d), { immediate: true });
// Message templates for the WhatsApp links.
if (!store.filterOptions?.message_templates) store.fetchFilterOptions();

const s = computed(() => report.value?.summary || {});

// Priority rule from Leads settings: website any|without|with, contact any|phone|email.
const rule = computed(() => report.value?.priority_rule || { website: "any", contact: "any" });
// Website figures only matter while the pitch is about websites.
const websiteFocus = computed(() => rule.value.website === "without");
const priorityHint = computed(() =>
  [
    `${t("leads.priority.hint.tiers", { days: 7 })} ${t("leads.priority.hint.base")}`,
    rule.value.website !== "any" ? t(`leads.priority.hint.website.${rule.value.website}`) : null,
    rule.value.contact !== "any" ? t(`leads.priority.hint.contact.${rule.value.contact}`) : null,
    t("leads.priority.hint.order"),
  ]
    .filter(Boolean)
    .join(", ") + ". " + t("leads.priority.hint.followUps")
);

// Why a lead is on the priority list (set by the report API).
const REASON_TONE = { stale_proposal: "warn", stale_qualified: "warn", qualify: "accent", top_category: "ok" };
const priorityReason = (lead) => {
  const reason = lead?.priority_reason;
  if (!reason || !REASON_TONE[reason.type]) return null;
  const label = reason.type.startsWith("stale_") && reason.days === null ? t(`leads.priority.reason.${reason.type}NoDate`) : t(`leads.priority.reason.${reason.type}`, { days: reason.days });
  return { tone: REASON_TONE[reason.type], label };
};

// --- Weekly trend (bar) -------------------------------------------------------
const trend = computed(() => report.value?.weekly_trend || []);
const trendSeries = computed(() => [
  { name: t("leads.report.trendAll"), data: trend.value.map((w) => w.total) },
  { name: t("leads.report.trendPriority"), data: trend.value.map((w) => w.priority ?? 0) },
]);
const trendOptions = computed(() => {
  const base = uiChartBase();
  return {
    ...base,
    chart: { ...base.chart, type: "bar" },
    plotOptions: { bar: { borderRadius: 4, borderRadiusApplication: "end", columnWidth: "55%" } },
    colors: [uiColor("line-strong"), uiColor("accent")],
    legend: { position: "top", horizontalAlign: "left", labels: { colors: uiColor("muted") } },
    xaxis: { categories: trend.value.map((w) => w.label), axisBorder: { show: false }, axisTicks: { show: false }, labels: { style: base.axisLabel } },
    yaxis: { labels: { style: base.axisLabel, formatter: (v) => Math.round(v) } },
  };
});

// --- Follow-up progress (donut) -------------------------------------------------
const byStatus = computed(() => report.value?.by_status || []);
const TONE_COLOR = { neutral: "muted", info: "info", warn: "warn", bad: "bad", ok: "ok", accent: "accent" };
const statusSeries = computed(() => byStatus.value.map((r) => r.total));
const statusOptions = computed(() => ({
  ...uiChartBase(),
  chart: { type: "donut", fontFamily: "inherit", animations: { enabled: false } },
  labels: byStatus.value.map((r) => t(`leads.status.${r.label}`)),
  colors: byStatus.value.map((r) => uiColor(TONE_COLOR[leadStatusTone(r.label)] || "muted")),
  legend: { position: "bottom", labels: { colors: uiColor("muted") } },
  stroke: { colors: [uiColor("surface")] },
  plotOptions: { pie: { donut: { size: "68%" } } },
}));

// --- Lead quality funnel (leads first contacted in the period) ------------------
const funnel = computed(() => report.value?.funnel || null);
const funnelSteps = computed(() => funnel.value?.steps || []);
const funnelTop = computed(() => Math.max(1, funnelSteps.value[0]?.total || 0));
const days1 = (v) => (v === null || v === undefined ? "—" : t("leads.funnel.days", { n: v }));
const funnelStats = computed(() => [
  { label: t("leads.funnel.qualifiedRate"), value: funnel.value?.qualified_rate === null || funnel.value?.qualified_rate === undefined ? "—" : `${funnel.value.qualified_rate}%` },
  { label: t("leads.funnel.toQualified"), value: days1(funnel.value?.median_days?.contacted_to_qualified) },
  { label: t("leads.funnel.toDeal"), value: days1(funnel.value?.median_days?.qualified_to_deal) },
  { label: t("leads.funnel.lost"), value: funnel.value?.lost ?? 0 },
]);
const qualityColumns = computed(() => [
  { key: "label", label: t("leads.fields.category") },
  { key: "contacted", label: t("leads.funnel.contacted"), align: "right", width: 110 },
  { key: "qualified", label: t("leads.funnel.qualified"), align: "right", width: 110 },
  { key: "deal", label: t("leads.status.deal"), align: "right", width: 80 },
  { key: "rate", label: t("leads.funnel.rate"), align: "right", width: 120 },
]);

// --- Lead sources & lost reasons --------------------------------------------------
const sourceRows = computed(() => (report.value?.by_source || []).map((r) => ({ ...r, label: r.source ? leadSourceLabel(r.source) : t("leads.sources.unknown") })));
const sourceColumns = computed(() => [
  { key: "label", label: t("leads.fields.source") },
  { key: "total", label: t("leads.sources.found"), align: "right", width: 90 },
  { key: "contacted", label: t("leads.funnel.contacted"), align: "right", width: 100 },
  { key: "qualified", label: t("leads.funnel.qualified"), align: "right", width: 100 },
  { key: "deal", label: t("leads.status.deal"), align: "right", width: 70 },
  { key: "rate", label: t("leads.funnel.rate"), align: "right", width: 120 },
]);
const lost = computed(() => report.value?.lost || { total: 0, without_reason: 0, reasons: [], by_stage: [] });
const lostTop = computed(() => Math.max(1, ...lost.value.reasons.map((r) => r.total)));

// --- Breakdown lists ------------------------------------------------------------
const maxOf = (rows) => Math.max(1, ...rows.map((r) => r.total));
const byCategory = computed(() => report.value?.new_by_category || []);
const byLocation = computed(() => report.value?.new_by_location || []);

// Long lists show ~7 rows at a time; scrolling loads the next 7.
const STEP = 7;
// Category/area lists: 5 rows in view, the rest by scrolling.
const LIST_VISIBLE = 5;
const breakdowns = computed(() => [
  { title: t("leads.report.byCategory"), rows: byCategory.value, load: categoryLoad },
  { title: t("leads.report.byLocation"), rows: byLocation.value, load: locationLoad },
]);
const categoryLoad = reactive(useScrollLoad(byCategory, { step: STEP }));
const locationLoad = reactive(useScrollLoad(byLocation, { step: STEP }));
const priorityLoad = reactive(useScrollLoad(computed(() => report.value?.priority || []), { step: STEP }));
const qualityLoad = reactive(useScrollLoad(computed(() => funnel.value?.by_category || []), { step: STEP }));
const websiteLoad = reactive(useScrollLoad(computed(() => report.value?.now_has_website || []), { step: STEP }));
// Table scroll box: ~7 rows high, header stays on top.
// Phones get the card list (the <ul>), scrolled the same way.
const scrollTable = "[&>div]:max-h-[434px] [&>div]:overflow-y-auto [&>ul]:max-h-[460px] [&>ul]:overflow-y-auto [&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-10";

const priorityColumns = computed(() => [
  { key: "name", label: t("leads.fields.name") },
  { key: "phone", label: t("leads.fields.contact") },
  { key: "review_count", label: t("leads.fields.reviews"), align: "right", width: 90 },
  { key: "status", label: t("leads.fields.status"), width: 190 },
  { key: "actions", label: "", align: "right", width: 120 },
]);
// Follow-up status, editable right here (e.g. after sending the WhatsApp).
// The lead stays in the list until the report is reloaded.
const followUpOptions = computed(() => leadStatusOptions());
async function changeStatus(lead, status) {
  if (status === lead.status) return;
  const previous = { status: lead.status, status_changed_at: lead.status_changed_at };
  await optimistic({
    apply: () => {
      Object.assign(lead, { status, status_changed_at: new Date().toISOString() });
      return () => Object.assign(lead, previous);
    },
    request: () => store.updateLead(lead.id, { status }),
    success: t("leads.list.statusUpdated"),
  });
}

const websiteColumns = computed(() => [
  { key: "name", label: t("leads.fields.name") },
  { key: "website", label: t("leads.fields.website") },
  { key: "status", label: t("leads.fields.status"), width: 160 },
]);
</script>

<template>
  <div class="p-1 sm:p-3 lg:p-5 space-y-5">
    <UiPageHeader :title="$t('leads.report.title')" :subtitle="$t('leads.report.subtitle')">
      <template #actions><LeadTabs /></template>
    </UiPageHeader>

    <div class="flex justify-end"><UiChips v-model="days" :options="periodOptions" size="sm" /></div>

    <div class="grid grid-cols-2 sm:grid-cols-3 gap-3" :class="websiteFocus ? 'lg:grid-cols-4 2xl:grid-cols-7' : 'lg:grid-cols-5'">
      <UiStat :label="$t('leads.report.total')" :value="s.total ?? 0" :icon="Users" :loading="loading && !report" />
      <UiStat v-if="websiteFocus" :label="$t('leads.report.noWebsite')" :value="s.no_website ?? 0" :icon="GlobeLock" tone="warn" :loading="loading && !report" />
      <UiStat :label="$t('leads.report.new')" :value="s.new ?? 0" :icon="Sparkles" :loading="loading && !report" />
      <UiStat :label="$t('leads.report.newPriority')" :value="s.new_priority ?? 0" :icon="Target" tone="accent" :loading="loading && !report" />
      <UiStat v-if="websiteFocus" :label="$t('leads.report.nowHasWebsite')" :value="s.now_has_website ?? 0" :icon="Globe" :loading="loading && !report" />
      <UiStat :label="$t('leads.report.withEmail')" :value="s.with_email ?? 0" :icon="Mail" :loading="loading && !report" />
      <UiStat :label="$t('leads.report.converted')" :value="s.converted ?? 0" :icon="Handshake" tone="ok" :loading="loading && !report" />
    </div>

    <!-- Lead quality: how far leads contacted in the period got, and which categories bring qualified ones. -->
    <div class="grid grid-cols-1 lg:grid-cols-5 gap-5">
      <UiCard :title="$t('leads.funnel.title')" :subtitle="$t('leads.funnel.subtitle', { days })" class="lg:col-span-2">
        <ul v-if="funnelSteps[0]?.total" class="space-y-3">
          <li v-for="step in funnelSteps" :key="step.stage" class="text-ui-small">
            <div class="flex justify-between gap-3 mb-1">
              <span class="text-ui-ink">{{ $t(`leads.status.${step.stage}`) }}</span>
              <span class="tabular-nums text-ui-muted">
                {{ step.total }}<span v-if="step.rate !== null" class="text-ui-faint"> · {{ step.rate }}%</span>
              </span>
            </div>
            <div class="h-1.5 rounded-full bg-ui-subtle overflow-hidden"><div class="h-full rounded-full bg-ui-accent" :style="{ width: `${(step.total / funnelTop) * 100}%` }"></div></div>
          </li>
        </ul>
        <UiEmpty v-else-if="report" :title="$t('leads.funnel.empty')" :message="$t('leads.funnel.emptyHint')" compact />
        <dl v-if="funnelSteps[0]?.total" class="grid grid-cols-2 gap-3 mt-5 pt-4 border-t border-ui-line">
          <div v-for="stat in funnelStats" :key="stat.label">
            <dt class="text-ui-cap text-ui-muted">{{ stat.label }}</dt>
            <dd class="text-ui-small font-medium text-ui-ink tabular-nums">{{ stat.value }}</dd>
          </div>
        </dl>
      </UiCard>
      <UiCard :title="$t('leads.funnel.byCategory')" :subtitle="$t('leads.funnel.byCategoryHint')" :padded="false" class="lg:col-span-3">
        <UiTable :columns="qualityColumns" :rows="qualityLoad.items" :loading="loading && !report" :skeleton-rows="4" :class="scrollTable" @scroll.capture="qualityLoad.onScroll">
          <template #cell-rate="{ row }"><span class="tabular-nums" :class="row.qualified ? 'text-ui-ink font-medium' : 'text-ui-faint'">{{ row.rate }}%</span></template>
          <template #mobile="{ row }">
            <div class="px-4 py-3 text-ui-small">
              <p class="font-medium text-ui-ink break-words">{{ row.label }}</p>
              <p class="text-ui-cap text-ui-muted tabular-nums">{{ $t("leads.funnel.mobileRow", { contacted: row.contacted, qualified: row.qualified, deal: row.deal, rate: row.rate }) }}</p>
            </div>
          </template>
          <template #empty><UiEmpty :title="$t('leads.funnel.empty')" compact /></template>
        </UiTable>
      </UiCard>
    </div>

    <!-- Where good leads come from, and why leads are lost. -->
    <div class="grid grid-cols-1 lg:grid-cols-5 gap-5">
      <UiCard :title="$t('leads.sources.title')" :subtitle="$t('leads.sources.subtitle', { days })" :padded="false" class="lg:col-span-3">
        <UiTable :columns="sourceColumns" :rows="sourceRows" :loading="loading && !report" :skeleton-rows="4" :class="scrollTable">
          <template #cell-rate="{ row }"><span class="tabular-nums" :class="row.qualified ? 'text-ui-ink font-medium' : 'text-ui-faint'">{{ row.rate === null ? "—" : `${row.rate}%` }}</span></template>
          <template #mobile="{ row }">
            <div class="px-4 py-3 text-ui-small">
              <p class="font-medium text-ui-ink break-words">{{ row.label }}</p>
              <p class="text-ui-cap text-ui-muted tabular-nums">{{ $t("leads.sources.mobileRow", { total: row.total, contacted: row.contacted, qualified: row.qualified, deal: row.deal, rate: row.rate ?? "—" }) }}</p>
            </div>
          </template>
          <template #empty><UiEmpty :title="$t('leads.sources.empty')" compact /></template>
        </UiTable>
      </UiCard>
      <UiCard :title="$t('leads.lost.reportTitle')" :subtitle="$t('leads.lost.reportSubtitle', { days })" class="lg:col-span-2">
        <template v-if="lost.total">
          <ul v-if="lost.reasons.length" class="space-y-3">
            <li v-for="row in lost.reasons" :key="row.reason" class="text-ui-small">
              <div class="flex justify-between gap-3 mb-1">
                <span class="text-ui-ink min-w-0 truncate" :title="lostReasonLabel(row.reason)">{{ lostReasonLabel(row.reason) }}</span>
                <span class="tabular-nums text-ui-muted shrink-0">{{ row.total }}<span class="text-ui-faint"> · {{ row.share }}%</span></span>
              </div>
              <div class="h-1.5 rounded-full bg-ui-subtle overflow-hidden"><div class="h-full rounded-full bg-ui-bad" :style="{ width: `${(row.total / lostTop) * 100}%` }"></div></div>
              <p v-if="row.after_interest" class="text-ui-cap text-ui-faint mt-0.5">{{ $t("leads.lost.afterInterest", { n: row.after_interest }) }}</p>
            </li>
          </ul>
          <dl class="grid grid-cols-2 gap-3 mt-5 pt-4 border-t border-ui-line">
            <div>
              <dt class="text-ui-cap text-ui-muted">{{ $t("leads.lost.total") }}</dt>
              <dd class="text-ui-small font-medium text-ui-ink tabular-nums">{{ lost.total }}</dd>
            </div>
            <div>
              <dt class="text-ui-cap text-ui-muted">{{ $t("leads.lost.withoutReason") }}</dt>
              <dd class="text-ui-small font-medium tabular-nums" :class="lost.without_reason ? 'text-ui-warn' : 'text-ui-ink'">{{ lost.without_reason }}</dd>
            </div>
            <div v-if="lost.by_stage.length" class="col-span-2">
              <dt class="text-ui-cap text-ui-muted">{{ $t("leads.lost.byStage") }}</dt>
              <dd class="text-ui-small text-ui-ink tabular-nums">{{ lost.by_stage.map((r) => `${$t(`leads.status.${r.stage}`)} ${r.total}`).join(" · ") }}</dd>
            </div>
          </dl>
        </template>
        <UiEmpty v-else-if="report" :title="$t('leads.lost.empty')" :message="$t('leads.lost.emptyHint')" compact />
      </UiCard>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-5">
      <UiCard :title="$t('leads.report.trend')" class="lg:col-span-2">
        <VueApexCharts v-if="report" type="bar" height="240" :options="trendOptions" :series="trendSeries" />
      </UiCard>
      <UiCard :title="$t('leads.report.byStatus')">
        <VueApexCharts v-if="statusSeries.length" type="donut" height="240" :options="statusOptions" :series="statusSeries" />
        <UiEmpty v-else-if="report" :title="$t('leads.report.empty')" compact />
      </UiCard>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <UiCard v-for="block in breakdowns" :key="block.title" :title="block.title">
        <ul v-if="block.rows.length" class="space-y-2.5 max-h-[204px] overflow-y-auto pr-2 -mr-2" @scroll="block.load.onScroll">
          <li v-for="r in block.load.items" :key="r.label" class="text-ui-small">
            <div class="flex justify-between gap-3 mb-1"><span class="truncate text-ui-ink">{{ r.label }}</span><span class="tabular-nums text-ui-muted">{{ r.total }}</span></div>
            <div class="h-1.5 rounded-full bg-ui-subtle overflow-hidden"><div class="h-full rounded-full bg-ui-accent" :style="{ width: `${(r.total / maxOf(block.rows)) * 100}%` }"></div></div>
          </li>
        </ul>
        <UiEmpty v-else-if="report" :title="$t('leads.report.empty')" compact />
        <p v-if="block.load.total > LIST_VISIBLE" class="text-ui-cap text-ui-faint mt-3">{{ $t("leads.report.scrollMore", { total: block.load.total }) }}</p>
      </UiCard>
    </div>

    <UiCard :title="$t('leads.report.priority')" :subtitle="priorityHint" :padded="false">
      <UiTable :columns="priorityColumns" :rows="priorityLoad.items" :loading="loading && !report" :skeleton-rows="5" :class="scrollTable" @scroll.capture="priorityLoad.onScroll">
        <template #cell-name="{ row }">
          <p class="font-medium text-ui-ink">{{ row.name }}</p>
          <p class="text-ui-cap text-ui-muted">{{ [row.category, row.location].filter(Boolean).join(" · ") }}</p>
          <UiBadge v-if="priorityReason(row)" :tone="priorityReason(row).tone" class="mt-1">{{ priorityReason(row).label }}</UiBadge>
        </template>
        <template #cell-phone="{ row }">
          <p class="tabular-nums text-ui-small text-ui-text">{{ row.phone || (row.email ? "" : "—") }}</p>
          <p v-if="row.email" class="text-ui-cap text-ui-muted break-all">{{ row.email }}</p>
        </template>
        <template #cell-status="{ row }">
          <UiStatusSelect v-if="can('leads-edit')" :model-value="row.status" :options="followUpOptions" :label="$t('leads.fields.status')" @change="(v) => changeStatus(row, v)" />
          <UiBadge v-else :tone="leadStatusTone(row.status)">{{ $t(`leads.status.${row.status}`) }}</UiBadge>
          <p v-if="statusChanged(row)" class="text-ui-cap text-ui-faint mt-1 whitespace-nowrap" :title="statusChanged(row).title">{{ statusChanged(row).label }}</p>
        </template>
        <template #cell-actions="{ row }">
          <div class="flex justify-end gap-0.5">
            <a v-if="whatsappUrl(row)" :href="whatsappUrl(row)" target="_blank" rel="noopener" :title="$t('leads.list.whatsapp')" class="ui-press w-8 h-8 inline-flex items-center justify-center rounded-ui-control text-ui-muted hover:bg-ui-ok-soft hover:text-ui-ok"><MessageCircle class="w-4 h-4" /></a>
            <a v-if="mailtoUrl(row)" :href="mailtoUrl(row)" :title="$t('leads.list.email')" class="ui-press w-8 h-8 inline-flex items-center justify-center rounded-ui-control text-ui-muted hover:bg-ui-info-soft hover:text-ui-info"><Mail class="w-4 h-4" /></a>
            <a v-if="row.maps_url" :href="row.maps_url" target="_blank" rel="noopener" :title="$t('leads.list.openMaps')" class="ui-press w-8 h-8 inline-flex items-center justify-center rounded-ui-control text-ui-muted hover:bg-ui-hover hover:text-ui-ink"><ExternalLink class="w-4 h-4" /></a>
          </div>
        </template>
        <template #mobile="{ row, number }">
          <div class="flex items-start gap-3 px-4 py-3">
            <span class="w-5 shrink-0 pt-0.5 text-ui-cap text-ui-faint tabular-nums">{{ number }}</span>
            <div class="flex-1 min-w-0">
              <p class="font-medium text-ui-ink break-words">{{ row.name }}</p>
              <p class="text-ui-cap text-ui-muted break-words">{{ [row.category, row.location].filter(Boolean).join(" · ") }}</p>
              <UiBadge v-if="priorityReason(row)" :tone="priorityReason(row).tone" class="mt-1">{{ priorityReason(row).label }}</UiBadge>
              <p class="text-ui-cap text-ui-text mt-0.5 tabular-nums">{{ row.phone || "—" }} · {{ $t("leads.report.reviewCount", { count: row.review_count ?? 0 }) }}</p>
              <p v-if="row.email" class="text-ui-cap text-ui-muted break-all">{{ row.email }}</p>
              <div class="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1.5">
                <UiStatusSelect v-if="can('leads-edit')" :model-value="row.status" :options="followUpOptions" :label="$t('leads.fields.status')" @change="(v) => changeStatus(row, v)" />
                <UiBadge v-else :tone="leadStatusTone(row.status)">{{ $t(`leads.status.${row.status}`) }}</UiBadge>
                <span v-if="statusChanged(row)" class="text-ui-cap text-ui-faint" :title="statusChanged(row).title">{{ statusChanged(row).label }}</span>
              </div>
            </div>
            <div class="flex shrink-0 gap-0.5">
              <a v-if="whatsappUrl(row)" :href="whatsappUrl(row)" target="_blank" rel="noopener" :title="$t('leads.list.whatsapp')" class="ui-press w-9 h-9 inline-flex items-center justify-center rounded-ui-control text-ui-muted hover:bg-ui-ok-soft hover:text-ui-ok"><MessageCircle class="w-4 h-4" /></a>
              <a v-if="mailtoUrl(row)" :href="mailtoUrl(row)" :title="$t('leads.list.email')" class="ui-press w-9 h-9 inline-flex items-center justify-center rounded-ui-control text-ui-muted hover:bg-ui-info-soft hover:text-ui-info"><Mail class="w-4 h-4" /></a>
              <a v-if="row.maps_url" :href="row.maps_url" target="_blank" rel="noopener" :title="$t('leads.list.openMaps')" class="ui-press w-9 h-9 inline-flex items-center justify-center rounded-ui-control text-ui-muted hover:bg-ui-hover hover:text-ui-ink"><ExternalLink class="w-4 h-4" /></a>
            </div>
          </div>
        </template>
        <template #empty><UiEmpty :title="$t('leads.report.empty')" compact /></template>
      </UiTable>
      <p v-if="priorityLoad.total > STEP" class="px-4 sm:px-5 py-2.5 border-t border-ui-line text-ui-cap text-ui-faint">{{ $t("leads.report.scrollMore", { total: priorityLoad.total }) }}</p>
    </UiCard>

    <UiCard v-if="websiteFocus" :title="$t('leads.report.nowHasWebsiteTitle')" :subtitle="$t('leads.report.nowHasWebsiteHint')" :padded="false">
      <UiTable :columns="websiteColumns" :rows="websiteLoad.items" :loading="loading && !report" :skeleton-rows="3" :class="scrollTable" @scroll.capture="websiteLoad.onScroll">
        <template #cell-website="{ row }"><a :href="row.website" target="_blank" rel="noopener" class="text-ui-small text-ui-accent hover:underline break-all">{{ row.website }}</a></template>
        <template #cell-status="{ row }"><UiBadge :tone="leadStatusTone(row.status)">{{ $t(`leads.status.${row.status}`) }}</UiBadge></template>
        <template #mobile="{ row, number }">
          <div class="flex items-start gap-3 px-4 py-3">
            <span class="w-5 shrink-0 pt-0.5 text-ui-cap text-ui-faint tabular-nums">{{ number }}</span>
            <div class="flex-1 min-w-0 space-y-1">
              <p class="font-medium text-ui-ink break-words">{{ row.name }}</p>
              <a :href="row.website" target="_blank" rel="noopener" class="block text-ui-cap text-ui-accent hover:underline truncate">{{ row.website }}</a>
              <UiBadge :tone="leadStatusTone(row.status)">{{ $t(`leads.status.${row.status}`) }}</UiBadge>
            </div>
          </div>
        </template>
        <template #empty><UiEmpty :title="$t('leads.report.empty')" compact /></template>
      </UiTable>
      <p v-if="websiteLoad.total > STEP" class="px-4 sm:px-5 py-2.5 border-t border-ui-line text-ui-cap text-ui-faint">{{ $t("leads.report.scrollMore", { total: websiteLoad.total }) }}</p>
    </UiCard>
  </div>
</template>
