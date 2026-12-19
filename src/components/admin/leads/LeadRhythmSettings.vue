<script setup>
import { ref, onMounted } from "vue";
import { useI18n } from "vue-i18n";
import { Save, Plus, Trash2 } from "lucide-vue-next";
import { UiCard, UiInput, UiButton, UiSkeleton } from "@/components/ui";
import { useLeadStore } from "@/stores/lead";
import { useToastStore } from "@/stores/toast";
import { errorMessage } from "@/helpers/errorHelper";

// Follow-up sequence (day N after the first contact + what to say) and the
// weekly targets shown on the Leads list.
const MAX_STEPS = 6;
const { t } = useI18n();
const store = useLeadStore();
const toast = useToastStore();

const loading = ref(true);
const saving = ref(false);
const errors = ref({});
const steps = ref([]);
const targets = ref({ contacts: 7, follow_ups: 8, proposals: 1 });

function fill(rhythm) {
  steps.value = (rhythm?.cadence || []).map((s) => ({ day: s.day, note: s.note || "" }));
  targets.value = { ...targets.value, ...(rhythm?.targets || {}) };
}

async function load() {
  try {
    const settings = store.settings?.rhythm ? store.settings : await store.fetchSettings();
    fill(settings.rhythm);
  } catch (err) {
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  } finally {
    loading.value = false;
  }
}

function addStep() {
  const last = steps.value[steps.value.length - 1]?.day || 0;
  steps.value.push({ day: last + 7, note: "" });
}

async function save() {
  saving.value = true;
  errors.value = {};
  try {
    const rhythm = await store.saveRhythm({
      cadence: steps.value.map((s) => ({ day: Number(s.day), note: s.note.trim() })),
      targets: Object.fromEntries(Object.entries(targets.value).map(([k, v]) => [k, Number(v)])),
    });
    fill(rhythm);
    if (store.settings) store.settings.rhythm = rhythm;
    toast.success(t("leads.rhythm.saved"));
  } catch (err) {
    errors.value = Object.fromEntries(Object.entries(err?.response?.data?.errors || {}).map(([k, v]) => [k, v[0]]));
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>

<template>
  <UiCard :title="$t('leads.rhythm.title')" :subtitle="$t('leads.rhythm.subtitle')">
    <UiSkeleton v-if="loading" class="h-32" />
    <form v-else class="space-y-5" @submit.prevent="save">
      <div class="space-y-2.5">
        <p class="text-ui-small font-medium text-ui-ink">{{ $t("leads.rhythm.sequence") }}</p>
        <p class="text-ui-cap text-ui-muted">{{ $t("leads.rhythm.sequenceHint") }}</p>
        <div v-for="(step, i) in steps" :key="i" class="rhythm-step">
          <UiInput v-model="step.day" type="number" min="1" max="90" :label="i === 0 ? $t('leads.rhythm.day') : ''" :aria-label="$t('leads.rhythm.day')" :error="errors[`cadence.${i}.day`]" />
          <UiInput v-model="step.note" :label="i === 0 ? $t('leads.rhythm.note') : ''" :aria-label="$t('leads.rhythm.note')" :placeholder="$t('leads.rhythm.notePlaceholder')" :error="errors[`cadence.${i}.note`]" />
          <UiButton type="button" variant="ghost" :icon="Trash2" :class="i === 0 ? 'mt-6' : ''" :aria-label="$t('leads.rhythm.remove')" @click="steps.splice(i, 1)" />
        </div>
        <p v-if="!steps.length" class="text-ui-cap text-ui-warn">{{ $t("leads.rhythm.off") }}</p>
        <UiButton v-if="steps.length < MAX_STEPS" type="button" size="sm" variant="secondary" :icon="Plus" @click="addStep">{{ $t("leads.rhythm.add") }}</UiButton>
      </div>

      <div class="space-y-2.5">
        <p class="text-ui-small font-medium text-ui-ink">{{ $t("leads.rhythm.targets") }}</p>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <UiInput v-for="key in ['contacts', 'follow_ups', 'proposals']" :key="key" v-model="targets[key]" type="number" min="0" :label="$t(`leads.weekly.${key}`)" :error="errors[`targets.${key}`]" />
        </div>
        <p class="text-ui-cap text-ui-muted">{{ $t("leads.rhythm.targetsHint") }}</p>
      </div>

      <div class="flex justify-end">
        <UiButton type="submit" :icon="Save" :loading="saving">{{ $t("leads.settings.save") }}</UiButton>
      </div>
    </form>
  </UiCard>
</template>

<style scoped>
.rhythm-step {
  display: grid;
  grid-template-columns: 88px 1fr auto;
  gap: 0.5rem;
  align-items: start;
}
</style>
