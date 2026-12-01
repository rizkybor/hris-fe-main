<script setup>
// KBLI rows for the company form: per row the KBLI 2020 code + title and
// its KBLI 2025 counterpart. Rows can be added and removed.
import { nextTick, ref } from "vue";
import { Plus, X } from "lucide-vue-next";

const rows = defineModel({ type: Array, default: () => [] });
const list = ref(null);

const blank = () => ({ code_2020: "", title_2020: "", code_2025: "", title_2025: "" });
const add = async () => {
  rows.value = [...rows.value, blank()];
  await nextTick();
  list.value?.querySelectorAll("[data-row]")[rows.value.length - 1]?.querySelector("input")?.focus();
};
const remove = (index) => (rows.value = rows.value.filter((_, i) => i !== index));
const update = (index, field, value) => {
  // KBLI codes are digits only.
  const clean = field.startsWith("code") ? value.replace(/\D/g, "").slice(0, 10) : value;
  rows.value = rows.value.map((row, i) => (i === index ? { ...row, [field]: clean } : row));
};

const input =
  "w-full h-[38px] px-3 bg-ui-surface text-ui-body text-ui-ink placeholder:text-ui-faint border border-ui-line-strong rounded-ui-control focus:outline-none focus:border-ui-accent focus:shadow-ui-focus";
</script>

<template>
  <div ref="list" class="space-y-3">
    <div
      v-for="(row, index) in rows"
      :key="index"
      data-row
      class="relative rounded-ui-control border border-ui-line bg-ui-subtle/50 p-3 pr-11"
    >
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <fieldset class="space-y-2 min-w-0">
          <legend class="text-ui-cap font-medium text-ui-muted mb-1.5">KBLI 2020</legend>
          <input :value="row.code_2020" :class="[input, 'tabular-nums']" inputmode="numeric" :placeholder="$t('company.kbli.codePlaceholder')" :aria-label="$t('company.kbli.code', { year: 2020 })" @input="update(index, 'code_2020', $event.target.value)" />
          <input :value="row.title_2020" :class="input" :placeholder="$t('company.kbli.titlePlaceholder')" :aria-label="$t('company.kbli.title', { year: 2020 })" @input="update(index, 'title_2020', $event.target.value)" />
        </fieldset>
        <fieldset class="space-y-2 min-w-0">
          <legend class="text-ui-cap font-medium text-ui-muted mb-1.5">KBLI 2025</legend>
          <input :value="row.code_2025" :class="[input, 'tabular-nums']" inputmode="numeric" :placeholder="$t('company.kbli.codePlaceholder')" :aria-label="$t('company.kbli.code', { year: 2025 })" @input="update(index, 'code_2025', $event.target.value)" />
          <input :value="row.title_2025" :class="input" :placeholder="$t('company.kbli.titlePlaceholder')" :aria-label="$t('company.kbli.title', { year: 2025 })" @input="update(index, 'title_2025', $event.target.value)" />
        </fieldset>
      </div>
      <button
        type="button"
        class="absolute top-2 right-2 w-8 h-8 inline-flex items-center justify-center rounded-ui-control text-ui-faint hover:text-ui-bad hover:bg-ui-bad-soft"
        :aria-label="$t('company.kbli.remove', { n: index + 1 })"
        :title="$t('common.actions.delete')"
        @click="remove(index)"
      >
        <X class="w-4 h-4" />
      </button>
    </div>
    <button type="button" class="inline-flex items-center gap-1.5 h-9 px-3 rounded-ui-control border border-dashed border-ui-line-strong text-ui-small font-medium text-ui-muted hover:text-ui-ink hover:bg-ui-subtle" @click="add">
      <Plus class="w-4 h-4" />{{ $t("company.kbli.add") }}
    </button>
  </div>
</template>
