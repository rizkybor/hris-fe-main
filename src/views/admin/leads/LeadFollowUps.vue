<script setup>
import { ref, computed, onMounted } from "vue";
import { storeToRefs } from "pinia";
import { useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { CalendarCheck, MessageCircle, Check, NotebookPen, ExternalLink, AlertCircle, RefreshCw, Handshake, Target } from "lucide-vue-next";
import { UiPageHeader, UiButton, UiBadge, UiEmpty, UiChips, UiModal } from "@/components/ui";
import Spinner from "@/components/common/skeleton/Spinner.vue";
import LeadTabs from "@/components/admin/leads/LeadTabs.vue";
import LeadEditDrawer from "@/components/admin/leads/LeadEditDrawer.vue";
import CrmActivityForm from "@/components/admin/crm/CrmActivityForm.vue";
import { activityIcon, activityIconClass, followUpWhen, crmDateTime, FOLLOW_UP_TONES, subjectWhatsappUrl } from "@/components/admin/crm/crmActivity";
import { useCrmStore } from "@/stores/crm";
import { useLeadStore } from "@/stores/lead";
import { useToastStore } from "@/stores/toast";
import { useListState } from "@/composables/useListState";
import { errorMessage } from "@/helpers/errorHelper";
import { can } from "@/helpers/permissionHelper";

// Every open follow-up on leads and clients: overdue first, then today,
// then upcoming. Log the outcome, mark done, or open the lead/client.
const { t } = useI18n();
const router = useRouter();
const store = useCrmStore();
const leadStore = useLeadStore();
const toast = useToastStore();
const { followUps } = storeToRefs(store);

const loading = ref(!store.followUpsLoaded);
const failed = ref(false);
async function load() {
  failed.value = false;
  try {
    await store.fetchFollowUps();
  } catch {
    failed.value = true;
  } finally {
    loading.value = false;
  }
}
onMounted(load);

const list = useListState("crm-follow-ups", { state: "" }, { remember: false });
const counts = computed(() => followUps.value.counts || {});
const stateOptions = computed(() => [
  { value: "", label: t("crm.page.all"), count: (counts.value.overdue || 0) + (counts.value.today || 0) + (counts.value.upcoming || 0) },
  { value: "overdue", label: t("crm.followUp.state.overdue"), count: counts.value.overdue || 0 },
  { value: "today", label: t("crm.followUp.state.today"), count: counts.value.today || 0 },
  { value: "upcoming", label: t("crm.followUp.state.upcoming"), count: counts.value.upcoming || 0 },
]);

const groups = computed(() => {
  const items = followUps.value.items || [];
  return ["overdue", "today", "upcoming"]
    .filter((s) => !list.state || list.state === s)
    .map((state) => ({ state, items: items.filter((i) => i.follow_up_state === state) }))
    .filter((g) => g.items.length);
});

const canWrite = (item) => (item.subject?.type === "lead" ? can("leads-edit") : can("clients-edit"));
const subjectKey = (item) => (item.subject?.type === "lead" ? { lead_id: item.subject.id } : { client_id: item.subject?.id });

// --- Log outcome -------------------------------------------------------------
const logging = ref(null);
const logOpen = ref(false);
const formRef = ref(null);
function openLog(item) {
  logging.value = item;
  logOpen.value = true;
}
function onLogged() {
  logOpen.value = false;
  load();
}

// --- Mark done ---------------------------------------------------------------
const busyId = ref(null);
async function markDone(item) {
  busyId.value = item.id;
  try {
    await store.setFollowUpDone(item.id, true);
    toast.success(t("crm.followUp.doneToast"));
  } catch (err) {
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  } finally {
    busyId.value = null;
  }
}

// --- Open the lead (drawer, on its Activity tab) or the client page ----------
const lead = ref(null);
const leadOpen = ref(false);
async function openSubject(item) {
  if (item.subject?.type === "client") {
    router.push({ name: "admin.clients.detail", params: { id: item.subject.id }, query: { tab: "activities" } });
    return;
  }
  busyId.value = item.id;
  try {
    lead.value = await leadStore.fetchLead(item.subject.id);
    leadOpen.value = true;
  } catch (err) {
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  } finally {
    busyId.value = null;
  }
}
</script>

<template>
  <div class="p-1 sm:p-3 lg:p-5 space-y-5">
    <UiPageHeader :title="$t('crm.page.title')" :subtitle="$t('crm.page.subtitle')">
      <template #actions>
        <LeadTabs />
      </template>
    </UiPageHeader>

    <section class="bg-ui-surface border border-ui-line rounded-ui-card min-w-0 overflow-hidden">
      <div class="px-4 sm:px-5 py-3.5 border-b border-ui-line overflow-x-auto [scrollbar-width:none]">
        <UiChips v-model="list.state" :options="stateOptions" class="min-w-max" />
      </div>

      <Spinner v-if="loading" :label="$t('common.states.loading')" />
      <UiEmpty v-else-if="failed" :icon="AlertCircle" :title="$t('crm.page.loadFailed')" compact>
        <UiButton variant="secondary" size="sm" :icon="RefreshCw" @click="load">{{ $t("common.actions.retry") }}</UiButton>
      </UiEmpty>
      <UiEmpty v-else-if="!groups.length" :icon="CalendarCheck" :title="list.state ? $t('crm.page.emptyFiltered') : $t('crm.page.empty')" :message="list.state ? '' : $t('crm.page.emptyHint')" compact />

      <div v-else>
        <div v-for="group in groups" :key="group.state">
          <p class="px-4 sm:px-5 py-2 bg-ui-subtle/60 border-b border-ui-line text-ui-cap font-semibold uppercase tracking-wide" :class="group.state === 'overdue' ? 'text-ui-bad' : 'text-ui-muted'">
            {{ $t(`crm.followUp.state.${group.state}`) }} · {{ group.items.length }}
          </p>
          <ul class="divide-y divide-ui-line">
            <li v-for="item in group.items" :key="item.id" class="px-4 sm:px-5 py-3.5 flex flex-col md:flex-row md:items-center gap-3">
              <div class="flex items-start gap-3 flex-1 min-w-0">
                <span class="w-8 h-8 shrink-0 rounded-full inline-flex items-center justify-center" :class="activityIconClass(item.type)">
                  <component :is="activityIcon(item.type)" class="w-4 h-4" />
                </span>
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-2">
                    <p class="font-medium text-ui-ink break-words">{{ item.subject?.name || "—" }}</p>
                    <UiBadge :tone="item.subject?.type === 'client' ? 'accent' : 'outline'">
                      <component :is="item.subject?.type === 'client' ? Handshake : Target" class="w-3 h-3 mr-1 inline" />{{ item.subject?.type === "client" ? $t("crm.page.client") : $t("crm.page.lead") }}
                    </UiBadge>
                    <UiBadge :tone="FOLLOW_UP_TONES[item.follow_up_state]" dot>{{ followUpWhen(item) }}</UiBadge>
                  </div>
                  <p v-if="item.follow_up_note" class="text-ui-small text-ui-text mt-0.5 break-words">{{ item.follow_up_note }}</p>
                  <p class="text-ui-cap text-ui-muted mt-0.5 break-words">
                    {{ $t(`crm.type.${item.type}`) }} {{ crmDateTime(item.occurred_at) }}<span v-if="item.notes"> — {{ item.notes.length > 140 ? item.notes.slice(0, 140) + "…" : item.notes }}</span>
                  </p>
                </div>
              </div>
              <div class="flex flex-wrap items-center gap-2 md:justify-end shrink-0 pl-11 md:pl-0">
                <UiButton v-if="subjectWhatsappUrl(item.subject)" size="sm" variant="secondary" :icon="MessageCircle" :href="subjectWhatsappUrl(item.subject)" target="_blank" rel="noopener">WhatsApp</UiButton>
                <UiButton v-if="canWrite(item)" size="sm" variant="secondary" :icon="NotebookPen" @click="openLog(item)">{{ $t("crm.page.logResult") }}</UiButton>
                <UiButton v-if="canWrite(item)" size="sm" variant="secondary" :icon="Check" :loading="busyId === item.id" class="text-ui-ok" @click="markDone(item)">{{ $t("crm.followUp.markDone") }}</UiButton>
                <UiButton size="sm" variant="ghost" :icon="ExternalLink" @click="openSubject(item)">{{ $t("crm.page.open") }}</UiButton>
              </div>
            </li>
          </ul>
        </div>
      </div>
    </section>

    <UiModal v-model:open="logOpen" :title="$t('crm.page.logTitle')" :description="logging?.subject?.name || ''" size="md">
      <CrmActivityForm v-if="logging" ref="formRef" :subject="subjectKey(logging)" :has-open-follow-up="true" :default-type="logging.type === 'note' ? 'call' : logging.type" form-id="crm-log-modal" :inline-submit="false" @saved="onLogged" />
      <template #footer>
        <UiButton variant="secondary" class="flex-1 sm:flex-none" @click="logOpen = false">{{ $t("common.actions.cancel") }}</UiButton>
        <UiButton type="submit" form="crm-log-modal" class="flex-1 sm:flex-none" :loading="formRef?.saving">{{ $t("crm.activity.save") }}</UiButton>
      </template>
    </UiModal>

    <LeadEditDrawer v-model:open="leadOpen" :lead="lead" initial-tab="activity" @saved="(l) => (lead = l)" />
  </div>
</template>
