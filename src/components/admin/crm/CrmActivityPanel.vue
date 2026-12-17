<script setup>
import { ref, computed, watch } from "vue";
import { useI18n } from "vue-i18n";
import { History, Check, RotateCcw, Pencil, Trash2, CalendarClock, AlertCircle, RefreshCw } from "lucide-vue-next";
import { UiBadge, UiButton, UiEmpty } from "@/components/ui";
import Spinner from "@/components/common/skeleton/Spinner.vue";
import CrmActivityForm from "./CrmActivityForm.vue";
import { useCrmStore } from "@/stores/crm";
import { useToastStore } from "@/stores/toast";
import { useAlertModalStore } from "@/stores/alertModal";
import { errorMessage } from "@/helpers/errorHelper";
import { activityIcon, activityIconClass, crmDateTime, followUpWhen, FOLLOW_UP_TONES } from "./crmActivity";

// Contact history of one lead or client: log form on top, timeline below.
const props = defineProps({
  leadId: { type: [Number, String], default: null },
  clientId: { type: [Number, String], default: null },
  canWrite: { type: Boolean, default: false },
  // Drawers have less room: no card chrome around the form.
  compact: { type: Boolean, default: false },
});
const emit = defineEmits(["logged", "count"]);

const { t } = useI18n();
const store = useCrmStore();
const toast = useToastStore();
const alertModal = useAlertModalStore();

const subject = computed(() => (props.leadId ? { lead_id: Number(props.leadId) } : { client_id: Number(props.clientId) }));
const activities = ref([]);
const loading = ref(true);
const failed = ref(false);
const editingId = ref(null);
const busyId = ref(null);

async function load() {
  loading.value = true;
  failed.value = false;
  try {
    activities.value = await store.fetchActivities(subject.value);
    emit("count", activities.value.length);
  } catch {
    failed.value = true;
  } finally {
    loading.value = false;
  }
}
watch(subject, load, { immediate: true });

const openFollowUps = computed(() => activities.value.filter((a) => a.follow_up_at && !a.follow_up_done_at));

function onLogged(activity) {
  // A new activity may have closed the earlier follow-ups: reload the list.
  load();
  emit("logged", activity);
}

function onEdited(activity) {
  activities.value = activities.value.map((a) => (a.id === activity.id ? activity : a));
  editingId.value = null;
}

async function toggleDone(activity) {
  busyId.value = activity.id;
  const done = !activity.follow_up_done_at;
  try {
    const saved = await store.setFollowUpDone(activity.id, done);
    activities.value = activities.value.map((a) => (a.id === saved.id ? saved : a));
    toast.success(t(done ? "crm.followUp.doneToast" : "crm.followUp.reopenToast"));
  } catch (err) {
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  } finally {
    busyId.value = null;
  }
}

async function remove(activity) {
  const ok = await alertModal.confirm(t("crm.activity.deleteConfirm"), { type: "danger" });
  if (!ok) return;
  try {
    await store.deleteActivity(activity.id);
    activities.value = activities.value.filter((a) => a.id !== activity.id);
    emit("count", activities.value.length);
    toast.success(t("crm.activity.deleted"));
  } catch (err) {
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  }
}

// An activity logged on the lead before it became this client.
const fromLead = (a) => props.clientId && a.subject?.type === "lead";
</script>

<template>
  <div class="space-y-5">
    <!-- Log form -->
    <section v-if="canWrite" :class="compact ? '' : 'bg-ui-surface border border-ui-line rounded-ui-card p-5 sm:p-6'">
      <h3 class="text-ui-h3 text-ui-ink mb-3">{{ $t("crm.activity.log") }}</h3>
      <CrmActivityForm :subject="subject" :has-open-follow-up="openFollowUps.length > 0" :form-id="`crm-form-${leadId || clientId}`" @saved="onLogged" />
    </section>
    <p v-else class="text-ui-cap text-ui-muted">{{ $t("crm.activity.readOnly") }}</p>

    <!-- Timeline -->
    <section :class="compact ? '' : 'bg-ui-surface border border-ui-line rounded-ui-card'">
      <header :class="compact ? 'pb-2 border-b border-ui-line' : 'px-5 sm:px-6 py-4 border-b border-ui-line'">
        <h3 class="text-ui-h3 text-ui-ink">{{ $t("crm.activity.title") }}</h3>
        <p v-if="!compact" class="text-ui-cap text-ui-muted">{{ $t("crm.activity.subtitle") }}</p>
      </header>

      <Spinner v-if="loading" :label="$t('common.states.loading')" />
      <UiEmpty v-else-if="failed" :icon="AlertCircle" :title="$t('crm.activity.loadFailed')" compact>
        <UiButton variant="secondary" size="sm" :icon="RefreshCw" @click="load">{{ $t("common.actions.retry") }}</UiButton>
      </UiEmpty>
      <UiEmpty v-else-if="!activities.length" :icon="History" :title="$t('crm.activity.empty')" :message="$t('crm.activity.emptyHint')" compact />

      <ol v-else class="divide-y divide-ui-line">
        <li v-for="a in activities" :key="a.id" :class="compact ? 'py-3.5' : 'px-5 sm:px-6 py-4'">
          <CrmActivityForm v-if="editingId === a.id" :subject="subject" :activity="a" :form-id="`crm-edit-${a.id}`" @saved="onEdited" @cancel="editingId = null" />
          <div v-else class="flex items-start gap-3">
            <span class="w-8 h-8 shrink-0 rounded-full inline-flex items-center justify-center" :class="activityIconClass(a.type)">
              <component :is="activityIcon(a.type)" class="w-4 h-4" />
            </span>
            <div class="flex-1 min-w-0">
              <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
                <p class="text-ui-small font-semibold text-ui-ink">{{ $t(`crm.type.${a.type}`) }}</p>
                <p class="text-ui-cap text-ui-muted">{{ crmDateTime(a.occurred_at) }}<span v-if="a.created_by"> · {{ $t("crm.activity.by", { name: a.created_by.name }) }}</span></p>
                <UiBadge v-if="fromLead(a)" tone="outline">{{ $t("crm.activity.fromLead") }}</UiBadge>
              </div>
              <p v-if="a.notes" class="text-ui-body text-ui-text mt-1 whitespace-pre-line break-words">{{ a.notes }}</p>

              <div v-if="a.follow_up_at" class="mt-2 flex flex-wrap items-center gap-2">
                <UiBadge :tone="FOLLOW_UP_TONES[a.follow_up_state] || 'neutral'" dot>
                  <CalendarClock class="w-3 h-3 mr-1 inline" />{{ followUpWhen(a) }}
                </UiBadge>
                <span v-if="a.follow_up_note" class="text-ui-cap text-ui-text" :class="{ 'line-through text-ui-faint': a.follow_up_done_at }">{{ a.follow_up_note }}</span>
                <button
                  v-if="canWrite"
                  type="button"
                  :disabled="busyId === a.id"
                  class="ui-press inline-flex items-center gap-1 h-7 px-2.5 rounded-full border text-ui-cap font-medium disabled:opacity-50"
                  :class="a.follow_up_done_at ? 'border-ui-line text-ui-muted hover:bg-ui-hover' : 'border-ui-ok/40 text-ui-ok hover:bg-ui-ok-soft'"
                  @click="toggleDone(a)"
                >
                  <RotateCcw v-if="a.follow_up_done_at" class="w-3.5 h-3.5" /><Check v-else class="w-3.5 h-3.5" />
                  {{ a.follow_up_done_at ? $t("crm.followUp.reopen") : $t("crm.followUp.markDone") }}
                </button>
              </div>
            </div>
            <div v-if="canWrite" class="flex items-center gap-0.5 shrink-0">
              <button type="button" :title="$t('crm.activity.edit')" :aria-label="$t('crm.activity.edit')" class="ui-press w-8 h-8 inline-flex items-center justify-center rounded-ui-control text-ui-muted hover:bg-ui-hover hover:text-ui-ink" @click="editingId = a.id"><Pencil class="w-4 h-4" /></button>
              <button type="button" :title="$t('crm.activity.delete')" :aria-label="$t('crm.activity.delete')" class="ui-press w-8 h-8 inline-flex items-center justify-center rounded-ui-control text-ui-muted hover:bg-ui-bad-soft hover:text-ui-bad" @click="remove(a)"><Trash2 class="w-4 h-4" /></button>
            </div>
          </div>
        </li>
      </ol>
    </section>
  </div>
</template>
