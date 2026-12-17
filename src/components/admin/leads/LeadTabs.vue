<script setup>
import { computed, onMounted } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { Settings } from "lucide-vue-next";
import { UiChips } from "@/components/ui";
import { can, canOneOf } from "@/helpers/permissionHelper";
import { useCrmStore } from "@/stores/crm";

// Section switcher shared by the three Leads pages.
const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const crm = useCrmStore();

// Follow-ups due now (overdue + today) as the tab's count; loaded once.
const showFollowUps = computed(() => canOneOf(["leads-menu", "leads-list", "clients-menu", "clients-list"]));
onMounted(() => showFollowUps.value && !crm.followUpsLoaded && crm.fetchFollowUps().catch(() => {}));

const options = computed(() =>
  [
    { value: "admin.leads.dashboard", label: t("leads.tabs.list"), show: canOneOf(["leads-menu", "leads-list"]) },
    { value: "admin.leads.followups", label: t("crm.page.tab"), show: showFollowUps.value, count: crm.dueCount || null },
    { value: "admin.leads.report", label: t("leads.tabs.report"), show: canOneOf(["leads-menu", "leads-list"]) },
  ].filter((o) => o.show)
);
// Search & settings sits apart as a gear button in the right corner.
const showSettings = computed(() => can("leads-search") || can("leads-setting"));
const onSettings = computed(() => route.name === "admin.leads.search");

const active = computed({
  get: () => route.name,
  set: (name) => name !== route.name && router.push({ name }),
});
</script>

<template>
  <div class="flex items-center gap-2 w-full sm:w-auto">
    <UiChips v-model="active" :options="options" />
    <RouterLink
      v-if="showSettings"
      :to="{ name: 'admin.leads.search' }"
      :title="t('leads.tabs.search')"
      :aria-label="t('leads.tabs.search')"
      :aria-current="onSettings ? 'page' : undefined"
      class="ui-press ml-auto sm:ml-0 shrink-0 w-8 h-8 inline-flex items-center justify-center rounded-full border"
      :class="onSettings ? 'bg-ui-ink text-white border-ui-ink' : 'bg-ui-surface text-ui-muted border-ui-line hover:bg-ui-hover hover:text-ui-ink'"
    >
      <Settings class="w-4 h-4" />
    </RouterLink>
  </div>
</template>
