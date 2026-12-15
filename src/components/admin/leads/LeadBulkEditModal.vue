<script setup>
import { ref, computed, watch } from "vue";
import { useI18n } from "vue-i18n";
import { UiModal, UiSelect, UiInput, UiButton, UiAlert } from "@/components/ui";
import { leadStatusOptions } from "./leadStatus";

const props = defineProps({
  count: { type: Number, default: 0 },
  saving: { type: Boolean, default: false },
  categories: { type: Array, default: () => [] },
  locations: { type: Array, default: () => [] },
});
const open = defineModel("open", { type: Boolean, default: false });
const emit = defineEmits(["submit"]);

const { t } = useI18n();
const form = ref({ status: "", category: "", location: "", notes: "" });
const error = ref("");

watch(open, (v) => {
  if (v) {
    form.value = { status: "", category: "", location: "", notes: "" };
    error.value = "";
  }
});

const unchanged = computed(() => ({ value: "", label: t("leads.bulk.noChange") }));
const statusOptions = computed(() => [unchanged.value, ...leadStatusOptions()]);
const categoryOptions = computed(() => [unchanged.value, ...props.categories.map((c) => ({ value: c, label: c }))]);
const locationOptions = computed(() => [unchanged.value, ...props.locations.map((l) => ({ value: l, label: l }))]);

function submit() {
  const data = Object.fromEntries(Object.entries(form.value).filter(([, v]) => v !== ""));
  if (!Object.keys(data).length) {
    error.value = t("leads.bulk.nothingToChange");
    return;
  }
  emit("submit", data);
}
</script>

<template>
  <UiModal v-model:open="open" :title="$t('leads.bulk.editTitle', { count })" :description="$t('leads.bulk.editHint')" size="sm">
    <form id="lead-bulk-form" class="space-y-4" @submit.prevent="submit">
      <UiAlert v-if="error" tone="bad">{{ error }}</UiAlert>
      <UiSelect v-model="form.status" :options="statusOptions" :label="$t('leads.fields.status')" />
      <UiSelect v-model="form.category" :options="categoryOptions" :label="$t('leads.fields.category')" />
      <UiSelect v-model="form.location" :options="locationOptions" :label="$t('leads.fields.location')" />
      <UiInput v-model="form.notes" :label="$t('leads.fields.notes')" :rows="3" :placeholder="$t('leads.bulk.noChange')" />
    </form>
    <template #footer="{ close }">
      <div class="flex justify-end gap-2 w-full">
        <UiButton variant="secondary" @click="close">{{ $t("common.actions.cancel") }}</UiButton>
        <UiButton type="submit" form="lead-bulk-form" :loading="saving">{{ $t("leads.edit.save") }}</UiButton>
      </div>
    </template>
  </UiModal>
</template>
