<script setup>
import { ref, computed, watch } from "vue";
import { useI18n } from "vue-i18n";
import { UiSelect, UiInput } from "@/components/ui";

// A suggestion list that also takes free text ("Tulis sendiri…"), so a
// source or lost reason is never forced into a fixed list.
const CUSTOM = "__custom";
const model = defineModel({ type: [String, null], default: "" });
const props = defineProps({
  options: { type: Array, default: () => [] },
  label: { type: String, default: "" },
  hint: { type: String, default: "" },
  error: { type: String, default: "" },
  placeholder: { type: String, default: "" },
  disabled: { type: Boolean, default: false },
  // First option, e.g. "-" or "Tidak diubah".
  emptyLabel: { type: String, default: "-" },
});

const { t } = useI18n();
const known = (v) => !v || props.options.some((o) => o.value === v);
const typing = ref(!known(model.value));
watch(model, (v) => {
  if (!known(v)) typing.value = true;
});

const selectOptions = computed(() => [{ value: "", label: props.emptyLabel }, ...props.options, { value: CUSTOM, label: t("leads.choice.custom") }]);
const selected = computed({
  get: () => (typing.value ? CUSTOM : model.value || ""),
  set: (v) => {
    typing.value = v === CUSTOM;
    model.value = v === CUSTOM ? "" : v;
  },
});
</script>

<template>
  <div class="space-y-2 min-w-0">
    <UiSelect v-model="selected" :options="selectOptions" :label="label" :hint="typing ? '' : hint" :error="typing ? '' : error" :disabled="disabled" />
    <UiInput v-if="typing" v-model="model" :placeholder="placeholder || $t('leads.choice.placeholder')" :hint="hint" :error="error" :disabled="disabled" :aria-label="label" />
  </div>
</template>
