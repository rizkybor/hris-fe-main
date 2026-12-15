<script setup>
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { UiChips } from "@/components/ui";
import { can, canOneOf } from "@/helpers/permissionHelper";

// Section switcher shared by the three Leads pages.
const { t } = useI18n();
const route = useRoute();
const router = useRouter();

const options = computed(() =>
  [
    { value: "admin.leads.dashboard", label: t("leads.tabs.list"), show: canOneOf(["leads-menu", "leads-list"]) },
    { value: "admin.leads.report", label: t("leads.tabs.report"), show: canOneOf(["leads-menu", "leads-list"]) },
    { value: "admin.leads.search", label: t("leads.tabs.search"), show: can("leads-search") || can("leads-setting") },
  ].filter((o) => o.show)
);

const active = computed({
  get: () => route.name,
  set: (name) => name !== route.name && router.push({ name }),
});
</script>

<template>
  <UiChips v-model="active" :options="options" />
</template>
