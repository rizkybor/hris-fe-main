<script setup>
import { ref, computed, onMounted } from "vue";
import { useI18n } from "vue-i18n";
import { KeyRound, Save, Trash2, CheckCircle2, AlertTriangle, ExternalLink } from "lucide-vue-next";
import { UiCard, UiInput, UiButton, UiBadge, UiSkeleton } from "@/components/ui";
import { useLeadStore } from "@/stores/lead";
import { useToastStore } from "@/stores/toast";
import { useAlertModalStore } from "@/stores/alertModal";
import { errorMessage } from "@/helpers/errorHelper";

// Apify account used by Leads searches. The token is write-only here: the
// API only ever returns its last 4 characters.
const emit = defineEmits(["saved"]);
const { t } = useI18n();
const store = useLeadStore();
const toast = useToastStore();
const alertModal = useAlertModalStore();

const info = ref(null);
const loading = ref(true);
const saving = ref(false);
const token = ref("");
const maxPlaces = ref("");
const tokenError = ref("");

async function load() {
  try {
    info.value = await store.fetchApifySettings();
    maxPlaces.value = info.value.max_places_per_search;
  } catch (err) {
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  } finally {
    loading.value = false;
  }
}

const sourceLabel = computed(() => (info.value?.source ? t(`leads.apify.source.${info.value.source}`) : ""));
const money = (v) => Number(v || 0).toFixed(2);

async function save() {
  tokenError.value = "";
  saving.value = true;
  try {
    const payload = { max_places_per_search: Number(maxPlaces.value) || null };
    if (token.value.trim()) payload.apify_token = token.value.trim();
    info.value = await store.saveApifySettings(payload);
    token.value = "";
    toast.success(t("leads.apify.saved"), info.value.username ? t("leads.apify.connectedAs", { username: info.value.username }) : "");
    emit("saved");
  } catch (err) {
    tokenError.value = err?.response?.data?.errors?.apify_token?.[0] ? errorMessage(err, "") : "";
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  } finally {
    saving.value = false;
  }
}

async function clearToken() {
  const ok = await alertModal.confirm(t("leads.apify.clearConfirm"), { type: "danger", confirmText: t("leads.apify.clear") });
  if (!ok) return;
  try {
    info.value = await store.clearApifySettings();
    toast.success(t("leads.apify.cleared"));
    emit("saved");
  } catch (err) {
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  }
}

onMounted(load);
</script>

<template>
  <UiCard :title="$t('leads.apify.title')" :subtitle="$t('leads.apify.subtitle')">
    <UiSkeleton v-if="loading" class="h-24" />
    <div v-else class="space-y-4">
      <div class="flex flex-wrap items-center gap-2 text-ui-small">
        <template v-if="info?.configured">
          <UiBadge tone="ok" dot><CheckCircle2 class="w-3 h-3 mr-1 inline" />{{ $t("leads.apify.connected") }}</UiBadge>
          <span class="text-ui-muted">{{ sourceLabel }}</span>
          <span class="font-mono text-ui-muted">{{ info.token_hint }}</span>
          <span v-if="info.username" class="text-ui-muted">· {{ $t("leads.apify.connectedAs", { username: info.username }) }}</span>
          <span v-if="info.credit" class="text-ui-muted">· {{ $t("leads.search.creditValue", { remaining: money(info.credit.remaining), max: money(info.credit.max) }) }}</span>
        </template>
        <UiBadge v-else tone="warn" dot><AlertTriangle class="w-3 h-3 mr-1 inline" />{{ $t("leads.apify.notConnected") }}</UiBadge>
      </div>

      <form class="grid grid-cols-1 md:grid-cols-[1fr_180px_auto] gap-3 items-end" @submit.prevent="save">
        <UiInput
          v-model="token"
          type="password"
          autocomplete="off"
          :icon="KeyRound"
          :label="info?.configured ? $t('leads.apify.replaceToken') : $t('leads.apify.token')"
          :placeholder="$t('leads.apify.tokenPlaceholder')"
          :hint="$t('leads.apify.tokenHint')"
          :error="tokenError"
        />
        <UiInput v-model="maxPlaces" type="number" :label="$t('leads.apify.maxPlaces')" :hint="$t('leads.apify.maxPlacesHint')" />
        <div class="flex gap-2 md:pb-6">
          <UiButton type="submit" :icon="Save" :loading="saving">{{ $t("leads.settings.save") }}</UiButton>
          <UiButton v-if="info?.source === 'backoffice'" type="button" variant="ghost" :icon="Trash2" class="text-ui-bad hover:bg-ui-bad-soft" @click="clearToken">{{ $t("leads.apify.clear") }}</UiButton>
        </div>
      </form>

      <a href="https://console.apify.com/settings/integrations" target="_blank" rel="noopener" class="inline-flex items-center gap-1 text-ui-cap text-ui-muted hover:text-ui-ink">
        <ExternalLink class="w-3.5 h-3.5" />{{ $t("leads.apify.whereToGet") }}
      </a>
    </div>
  </UiCard>
</template>
