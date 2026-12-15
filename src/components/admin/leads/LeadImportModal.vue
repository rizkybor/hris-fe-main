<script setup>
import { ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { Upload, FileSpreadsheet, CheckCircle2 } from "lucide-vue-next";
import { UiModal, UiButton, UiAlert } from "@/components/ui";
import { useLeadStore } from "@/stores/lead";
import { useToastStore } from "@/stores/toast";
import { errorMessage } from "@/helpers/errorHelper";

const open = defineModel("open", { type: Boolean, default: false });
const emit = defineEmits(["imported"]);

const { t } = useI18n();
const store = useLeadStore();
const toast = useToastStore();

const file = ref(null);
const uploading = ref(false);
const result = ref(null);
const error = ref("");

watch(open, (v) => {
  if (v) {
    file.value = null;
    result.value = null;
    error.value = "";
  }
});

function onPick(event) {
  file.value = event.target.files?.[0] || null;
  result.value = null;
  error.value = "";
}

async function upload() {
  if (!file.value) return;
  uploading.value = true;
  error.value = "";
  try {
    result.value = await store.importCsv(file.value);
    toast.success(t("leads.import.done"), t("leads.import.result", result.value));
    emit("imported", result.value);
  } catch (err) {
    error.value = errorMessage(err, t("common.toast.error"));
  } finally {
    uploading.value = false;
  }
}
</script>

<template>
  <UiModal v-model:open="open" :title="$t('leads.import.title')" :description="$t('leads.import.description')" size="sm">
    <div class="space-y-4">
      <label v-file-drop class="flex flex-col items-center justify-center gap-2 border border-dashed border-ui-line-strong rounded-ui-card p-6 text-center cursor-pointer hover:bg-ui-hover">
        <FileSpreadsheet class="w-7 h-7 text-ui-muted" />
        <span class="text-ui-small font-medium text-ui-ink">{{ file ? file.name : $t("leads.import.pick") }}</span>
        <input type="file" accept=".csv,text/csv" class="sr-only" @change="onPick" />
      </label>
      <p class="text-ui-cap text-ui-muted">{{ $t("leads.import.hint") }}</p>
      <UiAlert v-if="error" tone="bad">{{ error }}</UiAlert>
      <UiAlert v-if="result" tone="ok">
        <span class="inline-flex items-center gap-1.5"><CheckCircle2 class="w-4 h-4" />{{ $t("leads.import.result", result) }}</span>
        <span v-if="result.skipped" class="block mt-1">{{ $t("leads.import.skipped", result) }}</span>
        <span v-if="result.email_scan_queued" class="block mt-1">{{ $t("leads.email.afterImport") }}</span>
      </UiAlert>
    </div>
    <template #footer="{ close }">
      <div class="flex justify-end gap-2 w-full">
        <UiButton variant="secondary" @click="close">{{ $t("common.actions.close") }}</UiButton>
        <UiButton :icon="Upload" :loading="uploading" :disabled="!file" @click="upload">{{ $t("leads.import.submit") }}</UiButton>
      </div>
    </template>
  </UiModal>
</template>
