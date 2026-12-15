<script setup>
import { ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { Upload, FileSpreadsheet, CheckCircle2, Download } from "lucide-vue-next";
import { UiModal, UiButton, UiAlert, UiSwitch } from "@/components/ui";
import { useLeadStore } from "@/stores/lead";
import { useToastStore } from "@/stores/toast";
import { useAlertModalStore } from "@/stores/alertModal";
import { can } from "@/helpers/permissionHelper";
import { errorMessage } from "@/helpers/errorHelper";

const open = defineModel("open", { type: Boolean, default: false });
const emit = defineEmits(["imported"]);

const { t } = useI18n();
const store = useLeadStore();
const toast = useToastStore();
const alertModal = useAlertModalStore();

const file = ref(null);
const uploading = ref(false);
const result = ref(null);
const error = ref("");
// Replace = delete every existing lead first, then import this file.
const replace = ref(false);

watch(open, (v) => {
  if (v) {
    file.value = null;
    result.value = null;
    error.value = "";
    replace.value = false;
  }
});

function onPick(event) {
  file.value = event.target.files?.[0] || null;
  result.value = null;
  error.value = "";
}

const downloadingTemplate = ref(false);
async function downloadTemplate() {
  downloadingTemplate.value = true;
  try {
    await store.downloadImportTemplate();
  } catch (err) {
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  } finally {
    downloadingTemplate.value = false;
  }
}

async function upload() {
  if (!file.value) return;
  if (replace.value) {
    const ok = await alertModal.confirm(t("leads.import.replaceConfirm", { total: store.leadsData.meta.total || 0 }), {
      type: "danger",
      confirmText: t("leads.import.replaceSubmit"),
    });
    if (!ok) return;
  }
  uploading.value = true;
  error.value = "";
  try {
    result.value = await store.importCsv(file.value, { replace: replace.value });
    toast.success(t("leads.import.done"), t("leads.import.result", result.value));
    emit("imported", result.value);
  } catch (err) {
    // A gateway timeout (or a dropped connection) returns nginx's HTML page,
    // not our JSON: the import may still have finished on the server.
    const status = err?.response?.status;
    error.value = status === 504 || status === 502 || !err?.response ? t("leads.import.timeout") : errorMessage(err, t("common.toast.error"));
    emit("imported", null);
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
        <input type="file" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" class="sr-only" @change="onPick" />
      </label>
      <div class="flex items-start justify-between gap-3 rounded-ui-card bg-ui-subtle p-3">
        <p class="text-ui-cap text-ui-muted">{{ $t("leads.import.templateHint") }}</p>
        <UiButton size="sm" variant="secondary" :icon="Download" :loading="downloadingTemplate" class="shrink-0" @click="downloadTemplate">{{ $t("leads.import.template") }}</UiButton>
      </div>
      <p class="text-ui-cap text-ui-muted">{{ $t("leads.import.hint") }}</p>
      <div v-if="can('leads-delete')" class="rounded-ui-card border border-ui-line p-3">
        <UiSwitch v-model="replace" :label="$t('leads.import.replace')" :description="$t('leads.import.replaceHint')" />
      </div>
      <UiAlert v-if="error" tone="bad">{{ error }}</UiAlert>
      <UiAlert v-if="result" tone="ok">
        <span class="inline-flex items-center gap-1.5"><CheckCircle2 class="w-4 h-4" />{{ $t("leads.import.result", result) }}</span>
        <span v-if="result.replaced" class="block mt-1">{{ $t("leads.import.replaced", result) }}</span>
        <span v-if="result.skipped" class="block mt-1">{{ $t("leads.import.skipped", result) }}</span>
        <span v-if="result.email_scan_queued" class="block mt-1">{{ $t("leads.email.afterImport") }}</span>
      </UiAlert>
    </div>
    <template #footer="{ close }">
      <div class="flex justify-end gap-2 w-full">
        <UiButton variant="secondary" @click="close">{{ $t("common.actions.close") }}</UiButton>
        <UiButton :icon="Upload" :variant="replace ? 'danger' : 'primary'" :loading="uploading" :disabled="!file" @click="upload">{{ replace ? $t("leads.import.replaceSubmit") : $t("leads.import.submit") }}</UiButton>
      </div>
    </template>
  </UiModal>
</template>
