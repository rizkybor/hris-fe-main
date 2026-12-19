<script setup>
import { ref, computed, watch } from "vue";
import { useI18n } from "vue-i18n";
import { Save, CalendarClock } from "lucide-vue-next";
import { UiInput, UiButton, UiChips } from "@/components/ui";
import { useCrmStore } from "@/stores/crm";
import { useToastStore } from "@/stores/toast";
import { errorMessage } from "@/helpers/errorHelper";
import { ACTIVITY_TYPES, activityIcon, FOLLOW_UP_PRESETS, presetDate, toLocalInput, crmDateTime } from "./crmActivity";

// Log a contact (or edit one) and set the next follow-up.
const props = defineProps({
  // { lead_id } or { client_id } -- who the activity is about (new ones only).
  subject: { type: Object, required: true },
  // Editing an existing activity instead of logging a new one.
  activity: { type: Object, default: null },
  // The subject has an open follow-up: offer to close it on save.
  hasOpenFollowUp: { type: Boolean, default: false },
  // Form id, so a modal footer button can submit it.
  formId: { type: String, default: "crm-activity-form" },
  // Show the submit button inside the form (off when a footer has it).
  inlineSubmit: { type: Boolean, default: true },
  defaultType: { type: String, default: "call" },
});
const emit = defineEmits(["saved", "cancel"]);

const { t } = useI18n();
const store = useCrmStore();
const toast = useToastStore();

const blank = () => ({ type: props.defaultType, notes: "", occurred_at: "", follow_up_at: "", follow_up_note: "", close_previous: true, auto_follow_up: true });
// A new contact with a lead and no follow-up chosen: the API schedules the
// next step of the follow-up sequence while the lead hasn't answered.
const offersSequence = computed(() => !props.activity && !!props.subject?.lead_id && followMode.value === "none" && form.value.type !== "note");
const form = ref(blank());
const followMode = ref("none"); // none | tomorrow | in3 | in7 | custom
const customTime = ref(false);
const errors = ref({});
const saving = ref(false);

function reset() {
  errors.value = {};
  if (props.activity) {
    const a = props.activity;
    form.value = { type: a.type, notes: a.notes || "", occurred_at: toLocalInput(a.occurred_at), follow_up_at: toLocalInput(a.follow_up_at), follow_up_note: a.follow_up_note || "", close_previous: false };
    followMode.value = a.follow_up_at ? "custom" : "none";
    customTime.value = true;
  } else {
    form.value = blank();
    followMode.value = "none";
    customTime.value = false;
  }
}
watch(() => [props.activity, props.subject], reset, { immediate: true });

const typeOptions = computed(() => ACTIVITY_TYPES.map((value) => ({ value, label: t(`crm.type.${value}`), icon: activityIcon(value) })));
const followOptions = computed(() => [
  { value: "none", label: t("crm.followUp.none") },
  ...FOLLOW_UP_PRESETS.map((p) => ({ value: p.key, label: t(`crm.followUp.${p.key}`) })),
  { value: "custom", label: t("crm.followUp.custom") },
]);

watch(followMode, (mode) => {
  const preset = FOLLOW_UP_PRESETS.find((p) => p.key === mode);
  if (preset) form.value.follow_up_at = presetDate(preset.days);
  else if (mode === "none") form.value.follow_up_at = "";
  else if (mode === "custom" && !form.value.follow_up_at) form.value.follow_up_at = presetDate(1);
});

const iso = (local) => (local ? new Date(local).toISOString() : null);

async function submit() {
  saving.value = true;
  errors.value = {};
  const f = form.value;
  const payload = {
    type: f.type,
    notes: f.notes.trim() || null,
    occurred_at: customTime.value && f.occurred_at ? iso(f.occurred_at) : props.activity ? props.activity.occurred_at : null,
    follow_up_at: followMode.value === "none" ? null : iso(f.follow_up_at),
    follow_up_note: followMode.value === "none" ? null : f.follow_up_note.trim() || null,
  };
  try {
    let saved;
    if (props.activity) {
      saved = await store.updateActivity(props.activity.id, payload);
      toast.success(t("crm.activity.updated"));
    } else {
      const auto = offersSequence.value && f.auto_follow_up;
      saved = await store.createActivity({ ...props.subject, ...payload, close_previous: props.hasOpenFollowUp ? f.close_previous : true, auto_follow_up: auto });
      if (auto && saved?.follow_up_at) toast.success(t("crm.activity.saved"), t("crm.sequence.scheduled", { when: crmDateTime(saved.follow_up_at) }));
      else toast.success(t("crm.activity.saved"));
      reset();
    }
    emit("saved", saved);
  } catch (err) {
    errors.value = err?.response?.data?.errors || {};
    if (!Object.keys(errors.value).length) toast.error(t("common.toast.error"), errorMessage(err, ""));
  } finally {
    saving.value = false;
  }
}

const err = (key) => (errors.value[key] ? errors.value[key].join(", ") : "");
defineExpose({ saving, submit });
</script>

<template>
  <form :id="formId" class="space-y-4" @submit.prevent="submit">
    <div>
      <p class="text-ui-small font-medium text-ui-ink mb-1.5">{{ $t("crm.activity.type") }}</p>
      <div class="flex flex-wrap gap-1.5" role="radiogroup" :aria-label="$t('crm.activity.type')">
        <button
          v-for="opt in typeOptions"
          :key="opt.value"
          type="button"
          role="radio"
          :aria-checked="form.type === opt.value"
          class="ui-press inline-flex items-center gap-1.5 h-8 px-3 rounded-full border text-ui-small font-medium focus:outline-none focus-visible:shadow-ui-focus"
          :class="form.type === opt.value ? 'bg-ui-ink text-white border-ui-ink' : 'bg-ui-surface text-ui-text border-ui-line hover:bg-ui-hover'"
          @click="form.type = opt.value"
        >
          <component :is="opt.icon" class="w-3.5 h-3.5" />{{ opt.label }}
        </button>
      </div>
      <p v-if="err('type')" class="text-ui-cap text-ui-bad mt-1">{{ err("type") }}</p>
    </div>

    <UiInput v-model="form.notes" :label="$t('crm.activity.notes')" :placeholder="$t('crm.activity.notesPlaceholder')" :rows="3" :required="form.type === 'note'" :error="err('notes')" />

    <div>
      <UiInput v-if="customTime" v-model="form.occurred_at" type="datetime-local" :label="$t('crm.activity.occurredAt')" :error="err('occurred_at')" />
      <p v-else class="text-ui-cap text-ui-muted">
        {{ $t("crm.activity.occurredAt") }}: {{ $t("crm.activity.now") }} ·
        <button type="button" class="font-medium text-ui-accent hover:underline" @click="(form.occurred_at = toLocalInput(new Date())), (customTime = true)">{{ $t("crm.activity.changeTime") }}</button>
      </p>
    </div>

    <div class="rounded-ui-card border border-ui-line p-3.5 space-y-3">
      <p class="text-ui-small font-medium text-ui-ink inline-flex items-center gap-1.5"><CalendarClock class="w-4 h-4 text-ui-muted" />{{ $t("crm.followUp.label") }}</p>
      <UiChips v-model="followMode" :options="followOptions" size="sm" class="flex-wrap" />
      <template v-if="followMode !== 'none'">
        <UiInput v-if="followMode === 'custom'" v-model="form.follow_up_at" type="datetime-local" :label="$t('crm.followUp.at')" required :error="err('follow_up_at')" />
        <UiInput v-model="form.follow_up_note" :label="$t('crm.followUp.note')" :placeholder="$t('crm.followUp.notePlaceholder')" :error="err('follow_up_note')" />
      </template>
      <label v-if="offersSequence" class="flex items-start gap-2 text-ui-small text-ui-text cursor-pointer select-none">
        <input v-model="form.auto_follow_up" type="checkbox" class="w-4 h-4 mt-0.5 accent-[rgb(var(--ui-ink))]" />
        <span>{{ $t("crm.sequence.auto") }}<span class="block text-ui-cap text-ui-muted">{{ $t("crm.sequence.autoHint") }}</span></span>
      </label>
      <label v-if="hasOpenFollowUp && !activity" class="flex items-center gap-2 text-ui-small text-ui-text cursor-pointer select-none">
        <input v-model="form.close_previous" type="checkbox" class="w-4 h-4 accent-[rgb(var(--ui-ink))]" />
        {{ $t("crm.followUp.closePrevious") }}
      </label>
    </div>

    <div v-if="inlineSubmit" class="flex justify-end gap-2">
      <UiButton v-if="activity" variant="secondary" size="sm" @click="emit('cancel')">{{ $t("common.actions.cancel") }}</UiButton>
      <UiButton type="submit" size="sm" :icon="Save" :loading="saving">{{ $t("crm.activity.save") }}</UiButton>
    </div>
  </form>
</template>
