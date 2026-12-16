<script setup>
import { ref, computed, onMounted } from "vue";
import { useI18n } from "vue-i18n";
import { KeyRound, Save, Trash2, CheckCircle2, AlertTriangle, ExternalLink } from "lucide-vue-next";
import { UiCard, UiInput, UiButton, UiBadge, UiSkeleton } from "@/components/ui";
import { useLeadStore } from "@/stores/lead";
import { useToastStore } from "@/stores/toast";
import { useAlertModalStore } from "@/stores/alertModal";
import { errorMessage } from "@/helpers/errorHelper";

// Serper.dev account used by B2B/niche searches (Google Search). The key is
// write-only here: the API only returns its last 4 characters. Serper's free
// quota is one-time per account, so the card shows the lifetime usage.
const emit = defineEmits(["saved"]);
const { t } = useI18n();
const store = useLeadStore();
const toast = useToastStore();
const alertModal = useAlertModalStore();

const info = ref(null);
const loading = ref(true);
const saving = ref(false);
const apiKey = ref("");
const keyError = ref("");

async function load() {
  try {
    info.value = await store.fetchSerperSettings();
  } catch (err) {
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  } finally {
    loading.value = false;
  }
}

const sourceLabel = computed(() => (info.value?.source ? t(`leads.apify.source.${info.value.source}`) : ""));
const usage = computed(() => info.value?.usage || null);
const usedPercent = computed(() => (usage.value?.cap ? Math.min(100, (usage.value.used / usage.value.cap) * 100) : 0));

async function save() {
  keyError.value = "";
  if (!apiKey.value.trim()) return;
  saving.value = true;
  try {
    info.value = await store.saveSerperSettings({ serper_api_key: apiKey.value.trim() });
    apiKey.value = "";
    toast.success(t("leads.serper.saved"));
    emit("saved");
  } catch (err) {
    keyError.value = err?.response?.data?.errors?.serper_api_key?.[0] ? errorMessage(err, "") : "";
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  } finally {
    saving.value = false;
  }
}

async function clearKey() {
  const ok = await alertModal.confirm(t("leads.serper.clearConfirm"), { type: "danger", confirmText: t("leads.serper.clear") });
  if (!ok) return;
  try {
    info.value = await store.clearSerperSettings();
    toast.success(t("leads.serper.cleared"));
    emit("saved");
  } catch (err) {
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  }
}

onMounted(load);
defineExpose({ reload: load });
</script>

<template>
  <UiCard :title="$t('leads.serper.title')" :subtitle="$t('leads.serper.subtitle')">
    <UiSkeleton v-if="loading" class="h-24" />
    <div v-else class="space-y-4">
      <div class="flex flex-wrap items-center gap-2 text-ui-small">
        <template v-if="info?.configured">
          <UiBadge tone="ok" dot><CheckCircle2 class="w-3 h-3 mr-1 inline" />{{ $t("leads.apify.connected") }}</UiBadge>
          <span class="text-ui-muted">{{ sourceLabel }}</span>
          <span class="font-mono text-ui-muted">{{ info.key_hint }}</span>
        </template>
        <UiBadge v-else tone="warn" dot><AlertTriangle class="w-3 h-3 mr-1 inline" />{{ $t("leads.serper.notConnected") }}</UiBadge>
      </div>

      <div v-if="usage" class="space-y-1.5">
        <div class="flex justify-between gap-3 text-ui-cap">
          <span class="text-ui-muted">{{ $t("leads.serper.usage", { used: usage.used, cap: usage.cap }) }}</span>
          <span class="tabular-nums" :class="usage.remaining < 100 ? 'text-ui-warn' : 'text-ui-muted'">{{ $t("leads.serper.remaining", { remaining: usage.remaining }) }}</span>
        </div>
        <div class="h-1.5 rounded-full bg-ui-subtle overflow-hidden">
          <div class="h-full rounded-full" :class="usage.remaining < 100 ? 'bg-ui-warn' : 'bg-ui-accent'" :style="{ width: `${usedPercent}%` }"></div>
        </div>
      </div>

      <form class="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-3 items-end" @submit.prevent="save">
        <UiInput
          v-model="apiKey"
          type="password"
          autocomplete="off"
          :icon="KeyRound"
          :label="info?.configured ? $t('leads.serper.replaceKey') : $t('leads.serper.key')"
          :placeholder="$t('leads.serper.keyPlaceholder')"
          :hint="$t('leads.serper.keyHint')"
          :error="keyError"
        />
        <div class="flex gap-2 md:pb-6">
          <UiButton type="submit" :icon="Save" :loading="saving" :disabled="!apiKey.trim()">{{ $t("leads.settings.save") }}</UiButton>
          <UiButton v-if="info?.source === 'backoffice'" type="button" variant="ghost" :icon="Trash2" class="text-ui-bad hover:bg-ui-bad-soft" @click="clearKey">{{ $t("leads.serper.clear") }}</UiButton>
        </div>
      </form>

      <a href="https://serper.dev/api-key" target="_blank" rel="noopener" class="inline-flex items-center gap-1 text-ui-cap text-ui-muted hover:text-ui-ink">
        <ExternalLink class="w-3.5 h-3.5" />{{ $t("leads.serper.whereToGet") }}
      </a>
    </div>
  </UiCard>
</template>
