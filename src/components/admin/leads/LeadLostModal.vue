<script setup>
import { ref, computed, watch } from "vue";
import { UiModal, UiInput, UiButton } from "@/components/ui";
import LeadChoiceField from "./LeadChoiceField.vue";
import { lostReasonOptions } from "./leadStatus";

// Asked when a lead is moved to "Tidak tertarik" from the list: why it was
// lost. Optional (Lewati keeps the status change without a reason).
const props = defineProps({
  lead: { type: Object, default: null },
  used: { type: Array, default: () => [] },
  saving: { type: Boolean, default: false },
});
const open = defineModel("open", { type: Boolean, default: false });
const emit = defineEmits(["submit"]);

const form = ref({ lost_reason: "", lost_note: "" });
watch(open, (v) => v && (form.value = { lost_reason: props.lead?.lost_reason || "", lost_note: props.lead?.lost_note || "" }));
const options = computed(() => lostReasonOptions(props.used));

const submit = (skip = false) =>
  emit("submit", skip ? {} : { lost_reason: form.value.lost_reason.trim() || null, lost_note: form.value.lost_note.trim() || null });
</script>

<template>
  <UiModal v-model:open="open" :title="$t('leads.lost.askTitle')" :description="lead ? $t('leads.lost.askHint', { name: lead.name }) : ''" size="sm">
    <form id="lead-lost-form" class="space-y-4" @submit.prevent="submit()">
      <LeadChoiceField v-model="form.lost_reason" :options="options" :label="$t('leads.lost.reason')" :empty-label="$t('leads.lost.pick')" />
      <UiInput v-model="form.lost_note" :label="$t('leads.lost.note')" :placeholder="$t('leads.lost.notePlaceholder')" :rows="2" />
    </form>
    <template #footer>
      <div class="flex justify-end gap-2 w-full">
        <UiButton variant="secondary" :disabled="saving" @click="submit(true)">{{ $t("leads.lost.skip") }}</UiButton>
        <UiButton type="submit" form="lead-lost-form" :loading="saving">{{ $t("leads.lost.save") }}</UiButton>
      </div>
    </template>
  </UiModal>
</template>
