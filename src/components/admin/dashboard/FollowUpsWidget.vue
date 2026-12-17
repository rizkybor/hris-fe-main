<script setup>
import { ref, computed, onMounted } from "vue";
import { storeToRefs } from "pinia";
import { CalendarCheck, Handshake, Target } from "lucide-vue-next";
import DashboardWidgetCard from "./DashboardWidgetCard.vue";
import Skeleton from "@/components/common/skeleton/Skeleton.vue";
import { UiBadge, UiEmpty } from "@/components/ui";
import { useCrmStore } from "@/stores/crm";
import { followUpWhen, FOLLOW_UP_TONES } from "@/components/admin/crm/crmActivity";

// CRM: overdue and today's follow-ups on leads and clients.
const store = useCrmStore();
const { followUps } = storeToRefs(store);
const loading = ref(!store.followUpsLoaded);
const failed = ref(false);

onMounted(async () => {
  try {
    await store.fetchFollowUps();
  } catch {
    failed.value = true;
  } finally {
    loading.value = false;
  }
});

const counts = computed(() => followUps.value.counts || {});
// What needs doing now first; fall back to the next upcoming ones.
const shown = computed(() => {
  const items = followUps.value.items || [];
  const due = items.filter((i) => i.follow_up_state !== "upcoming");
  return (due.length ? due : items).slice(0, 5);
});
</script>

<template>
  <DashboardWidgetCard :title="$t('crm.widget.title')" :subtitle="$t('crm.widget.subtitle')" :to="{ name: 'admin.leads.followups' }">
    <div v-if="loading" class="space-y-3">
      <Skeleton height="64px" rounded="10px" />
      <Skeleton v-for="i in 3" :key="i" height="40px" rounded="10px" />
    </div>
    <p v-else-if="failed" class="text-ui-small text-ui-muted py-8 text-center">{{ $t("crm.page.loadFailed") }}</p>
    <template v-else>
      <div class="grid grid-cols-3 gap-2 mb-3">
        <div v-for="key in ['overdue', 'today', 'upcoming']" :key="key" class="rounded-ui-control bg-ui-subtle px-3 py-2.5 min-w-0">
          <p class="text-ui-cap text-ui-muted truncate">{{ $t(`crm.widget.${key}`) }}</p>
          <p class="text-ui-h3 tabular-nums mt-0.5" :class="key === 'overdue' && counts.overdue ? 'text-ui-bad' : 'text-ui-ink'">{{ counts[key] || 0 }}</p>
        </div>
      </div>
      <UiEmpty v-if="!shown.length" :icon="CalendarCheck" :title="$t('crm.widget.allClear')" compact />
      <ul v-else class="divide-y divide-ui-line -mx-1">
        <li v-for="item in shown" :key="item.id">
          <RouterLink :to="{ name: 'admin.leads.followups' }" class="flex items-center gap-3 px-1 py-2.5 rounded-ui-control hover:bg-ui-hover">
            <component :is="item.subject?.type === 'client' ? Handshake : Target" class="w-4 h-4 text-ui-muted shrink-0" />
            <div class="flex-1 min-w-0">
              <p class="text-ui-small font-medium text-ui-ink truncate">{{ item.subject?.name || "—" }}</p>
              <p v-if="item.follow_up_note" class="text-ui-cap text-ui-muted truncate">{{ item.follow_up_note }}</p>
            </div>
            <UiBadge :tone="FOLLOW_UP_TONES[item.follow_up_state]" dot class="shrink-0">{{ followUpWhen(item) }}</UiBadge>
          </RouterLink>
        </li>
      </ul>
    </template>
  </DashboardWidgetCard>
</template>
