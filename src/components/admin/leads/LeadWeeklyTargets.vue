<script setup>
import { ref, computed, onMounted } from "vue";
import { Target } from "lucide-vue-next";
import { useLeadStore } from "@/stores/lead";
import { localeTag } from "@/i18n";

// This week's sales habit on the Leads list: new contacts, follow-ups and
// offers/demos against the weekly targets (Pencarian & Pengaturan).
const store = useLeadStore();
const data = ref(null);

async function load() {
  try {
    data.value = await store.fetchWeeklyProgress();
  } catch {
    /* the list works without it */
  }
}

const range = computed(() => {
  if (!data.value) return "";
  const fmt = (d) => new Date(`${d}T00:00:00`).toLocaleDateString(localeTag(), { day: "numeric", month: "short" });
  return `${fmt(data.value.week_start)} – ${fmt(data.value.week_end)}`;
});
const items = computed(() => (data.value?.items || []).filter((i) => i.target > 0));
const percent = (i) => Math.min(100, (i.done / i.target) * 100);
const barClass = (i) => (i.done >= i.target ? "bg-ui-ok" : "bg-ui-accent");

onMounted(load);
defineExpose({ reload: load });
</script>

<template>
  <section v-if="items.length" class="bg-ui-surface border border-ui-line rounded-ui-card px-4 sm:px-5 py-3.5 space-y-3">
    <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5">
      <Target class="w-4 h-4 text-ui-muted" />
      <p class="text-ui-small font-medium text-ui-ink">{{ $t("leads.weekly.title") }}</p>
      <span class="text-ui-cap text-ui-muted">{{ range }} · {{ $t("leads.weekly.daysLeft", { n: data.days_left }, data.days_left) }}</span>
    </div>
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
      <div v-for="item in items" :key="item.key" class="space-y-1.5">
        <div class="flex items-baseline justify-between gap-2">
          <span class="text-ui-cap text-ui-muted">{{ $t(`leads.weekly.${item.key}`) }}</span>
          <span class="text-ui-small font-semibold text-ui-ink tabular-nums">{{ item.done }}<span class="font-normal text-ui-muted">/{{ item.target }}</span></span>
        </div>
        <div class="h-1.5 rounded-full bg-ui-subtle overflow-hidden" role="progressbar" :aria-valuenow="item.done" :aria-valuemax="item.target" :aria-label="$t(`leads.weekly.${item.key}`)">
          <div class="h-full rounded-full transition-all" :class="barClass(item)" :style="{ width: `${percent(item)}%` }"></div>
        </div>
        <p class="text-ui-cap text-ui-faint tabular-nums">{{ $t("leads.weekly.lastWeek", { n: item.last_week }) }}</p>
      </div>
    </div>
  </section>
</template>
