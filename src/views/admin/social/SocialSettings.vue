<script setup>
import { ref, computed, onMounted } from "vue";
import { useI18n } from "vue-i18n";
import { ArrowLeft, CheckCircle2, AlertTriangle, Facebook, Instagram, PlugZap, Unplug, KeyRound, ExternalLink, Activity, ShieldCheck, Save, Trash2 } from "lucide-vue-next";
import { UiPageHeader, UiCard, UiInput, UiSelect, UiButton, UiBadge, UiSkeleton, UiAlert } from "@/components/ui";
import { socialDateTime } from "@/components/admin/social/socialStatus";
import { useSocialStore } from "@/stores/social";
import { useToastStore } from "@/stores/toast";
import { useAlertModalStore } from "@/stores/alertModal";
import { errorMessage } from "@/helpers/errorHelper";

// Connects the Facebook Page + Instagram. The token pasted here is used once
// to get a non-expiring Page token, stored encrypted by the API and never
// shown again. Only the free Graph API is used (no ads, no WhatsApp API).
const { t } = useI18n();
const store = useSocialStore();
const toast = useToastStore();
const alertModal = useAlertModalStore();

const loading = ref(true);
const connecting = ref(false);
const testing = ref(false);
const summary = ref(null);
const pages = ref([]); // when the token manages several Pages
const form = ref({ meta_app_id: "", meta_app_secret: "", user_token: "", page_id: "" });
const errors = ref({});
const googleKey = ref("");
const googleError = ref("");
const savingGoogle = ref(false);

const info = computed(() => store.settings);
const pageOptions = computed(() => [
  { value: "", label: t("social.settings.choosePage") },
  ...pages.value.map((p) => ({ value: p.id, label: p.ig_username ? `${p.name} · @${p.ig_username}` : p.name })),
]);

const PERMISSIONS = ["pages_show_list", "pages_read_engagement", "pages_manage_posts", "business_management", "instagram_basic", "instagram_content_publish", "instagram_manage_insights"];

async function load() {
  try {
    await store.fetchSettings();
    form.value.meta_app_id = info.value?.meta_app_id || "";
  } catch (err) {
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  } finally {
    loading.value = false;
  }
}

async function connect() {
  errors.value = {};
  connecting.value = true;
  try {
    await store.connect({
      meta_app_id: form.value.meta_app_id.trim() || null,
      meta_app_secret: form.value.meta_app_secret.trim() || null,
      user_token: form.value.user_token.trim(),
      page_id: form.value.page_id || null,
    });
    form.value = { ...form.value, meta_app_secret: "", user_token: "", page_id: "" };
    pages.value = [];
    summary.value = null;
    toast.success(t("social.settings.connected"));
  } catch (err) {
    const data = err?.response?.data;
    if (data?.data?.pages?.length) {
      pages.value = data.data.pages;
    }
    errors.value = Object.fromEntries(Object.entries(data?.errors || {}).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  } finally {
    connecting.value = false;
  }
}

async function test() {
  testing.value = true;
  try {
    summary.value = await store.testConnection();
    toast.success(t("social.settings.testOk"));
  } catch (err) {
    summary.value = null;
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  } finally {
    testing.value = false;
  }
}

async function disconnect() {
  const ok = await alertModal.confirm(t("social.settings.disconnectConfirm"), { type: "danger", confirmText: t("social.settings.disconnect") });
  if (!ok) return;
  try {
    await store.disconnect();
    summary.value = null;
    toast.success(t("social.settings.disconnected"));
  } catch (err) {
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  }
}

async function saveGoogle() {
  googleError.value = "";
  savingGoogle.value = true;
  try {
    await store.saveGoogleKey(googleKey.value.trim());
    googleKey.value = "";
    toast.success(t("social.google.saved"));
  } catch (err) {
    googleError.value = err?.response?.data?.errors?.google_api_key?.[0] || errorMessage(err, "");
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  } finally {
    savingGoogle.value = false;
  }
}

async function clearGoogle() {
  const ok = await alertModal.confirm(t("social.google.clearConfirm"), { type: "danger", confirmText: t("social.google.clear") });
  if (!ok) return;
  try {
    await store.clearGoogleKey();
    toast.success(t("social.google.cleared"));
  } catch (err) {
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  }
}

const fmt = (n) => (n === null || n === undefined ? "—" : Number(n).toLocaleString("id-ID"));

onMounted(load);
</script>

<template>
  <div class="p-1 sm:p-3 lg:p-5 space-y-5">
    <UiPageHeader :title="$t('social.settings.title')" :subtitle="$t('social.settings.subtitle')">
      <template #actions>
        <UiButton variant="secondary" :icon="ArrowLeft" :to="{ name: 'admin.social.posts' }">{{ $t("social.settings.back") }}</UiButton>
      </template>
    </UiPageHeader>

    <UiSkeleton v-if="loading" class="h-40" />
    <div v-else class="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_380px] gap-5 items-start">
      <div class="space-y-5 min-w-0">
        <!-- Status -->
        <UiCard :title="$t('social.settings.statusTitle')">
          <div class="space-y-4">
            <div class="flex flex-wrap items-center gap-2 text-ui-small">
              <UiBadge v-if="info?.connected" tone="ok" dot><CheckCircle2 class="w-3 h-3 mr-1 inline" />{{ $t("social.settings.isConnected") }}</UiBadge>
              <UiBadge v-else tone="warn" dot><AlertTriangle class="w-3 h-3 mr-1 inline" />{{ $t("social.settings.notConnected") }}</UiBadge>
              <span v-if="info?.connected_at" class="text-ui-cap text-ui-muted">{{ $t("social.settings.since", { at: socialDateTime(info.connected_at) }) }}</span>
            </div>

            <div v-if="info?.connected" class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div class="rounded-ui-card border border-ui-line px-4 py-3 flex items-start gap-3 min-w-0">
                <Facebook class="w-5 h-5 text-[#1877F2] shrink-0 mt-0.5" />
                <div class="min-w-0">
                  <p class="text-ui-cap text-ui-muted">{{ $t("social.settings.page") }}</p>
                  <p class="text-ui-small font-medium text-ui-ink break-words">{{ info.page_name }}</p>
                  <p v-if="summary?.page" class="text-ui-cap text-ui-muted">{{ $t("social.settings.followers", { n: fmt(summary.page.followers) }) }}</p>
                </div>
              </div>
              <div class="rounded-ui-card border border-ui-line px-4 py-3 flex items-start gap-3 min-w-0">
                <Instagram class="w-5 h-5 text-[#E1306C] shrink-0 mt-0.5" />
                <div class="min-w-0">
                  <p class="text-ui-cap text-ui-muted">Instagram</p>
                  <p class="text-ui-small font-medium text-ui-ink break-words">{{ info.ig_username ? `@${info.ig_username}` : $t("social.settings.igNotLinked") }}</p>
                  <p v-if="summary?.instagram" class="text-ui-cap text-ui-muted">{{ $t("social.settings.igStats", { followers: fmt(summary.instagram.followers), posts: fmt(summary.instagram.media_count) }) }}</p>
                </div>
              </div>
            </div>
            <UiAlert v-if="info?.connected && !info.ig_username" tone="warn" :message="$t('social.settings.igHint')" />

            <div v-if="info?.connected" class="flex flex-wrap gap-2">
              <UiButton variant="secondary" :icon="Activity" :loading="testing" @click="test">{{ $t("social.settings.test") }}</UiButton>
              <UiButton variant="ghost" :icon="Unplug" class="text-ui-bad hover:bg-ui-bad-soft" @click="disconnect">{{ $t("social.settings.disconnect") }}</UiButton>
            </div>
          </div>
        </UiCard>

        <!-- Connect form -->
        <UiCard :title="info?.connected ? $t('social.settings.reconnectTitle') : $t('social.settings.connectTitle')" :subtitle="$t('social.settings.connectSubtitle')">
          <form class="space-y-4" @submit.prevent="connect">
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
              <UiInput v-model="form.meta_app_id" autocomplete="off" :label="$t('social.settings.appId')" placeholder="1234567890123456" :hint="$t('social.settings.appIdHint')" :error="errors.meta_app_id || ''" mono />
              <UiInput
                v-model="form.meta_app_secret"
                type="password"
                autocomplete="new-password"
                :icon="KeyRound"
                :label="$t('social.settings.appSecret')"
                :placeholder="info?.app_secret_configured ? '••••••••' : ''"
                :hint="info?.app_secret_configured ? $t('social.settings.appSecretSaved') : $t('social.settings.appSecretHint')"
                :error="errors.meta_app_secret || ''"
              />
            </div>
            <UiInput
              v-model="form.user_token"
              type="password"
              autocomplete="off"
              :icon="KeyRound"
              :label="$t('social.settings.userToken')"
              :hint="$t('social.settings.userTokenHint')"
              :error="errors.user_token || ''"
              required
            />
            <UiSelect v-if="pages.length" v-model="form.page_id" :options="pageOptions" :label="$t('social.settings.choosePageLabel')" :error="errors.page_id || ''" />
            <div class="flex flex-wrap items-center gap-3">
              <UiButton type="submit" :icon="PlugZap" :loading="connecting" :disabled="!form.user_token.trim() || (pages.length > 0 && !form.page_id)">{{ $t("social.settings.connect") }}</UiButton>
              <span class="inline-flex items-center gap-1.5 text-ui-cap text-ui-muted"><ShieldCheck class="w-3.5 h-3.5" />{{ $t("social.settings.tokenSafe") }}</span>
            </div>
          </form>
        </UiCard>

        <!-- Google Drive -->
        <UiCard :title="$t('social.google.title')" :subtitle="$t('social.google.subtitle')">
          <div class="space-y-4">
            <div class="flex flex-wrap items-center gap-2 text-ui-small">
              <template v-if="info?.google_configured">
                <UiBadge tone="ok" dot><CheckCircle2 class="w-3 h-3 mr-1 inline" />{{ $t("social.google.ready") }}</UiBadge>
                <span class="text-ui-muted">{{ info.google_source === "env" ? ".env" : $t("social.google.fromBackoffice") }}</span>
                <span class="font-mono text-ui-muted">{{ info.google_key_hint }}</span>
              </template>
              <UiBadge v-else tone="warn" dot><AlertTriangle class="w-3 h-3 mr-1 inline" />{{ $t("social.google.notReady") }}</UiBadge>
            </div>
            <form class="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-3 items-end" @submit.prevent="saveGoogle">
              <UiInput v-model="googleKey" type="password" autocomplete="off" :icon="KeyRound" :label="info?.google_configured ? $t('social.google.replace') : $t('social.google.key')" placeholder="AIza…" :hint="$t('social.google.keyHint')" :error="googleError" />
              <div class="flex gap-2 md:pb-6">
                <UiButton type="submit" :icon="Save" :loading="savingGoogle" :disabled="googleKey.trim().length < 20">{{ $t("social.google.save") }}</UiButton>
                <UiButton v-if="info?.google_source === 'backoffice'" type="button" variant="ghost" :icon="Trash2" class="text-ui-bad hover:bg-ui-bad-soft" @click="clearGoogle">{{ $t("social.google.clear") }}</UiButton>
              </div>
            </form>
            <ol class="space-y-1.5 text-ui-cap text-ui-text list-decimal pl-5 marker:text-ui-muted">
              <li>{{ $t("social.google.steps.project") }} <a href="https://console.cloud.google.com/projectcreate" target="_blank" rel="noopener" class="inline-flex items-center gap-0.5 text-ui-accent hover:underline">console.cloud.google.com<ExternalLink class="w-3 h-3" /></a></li>
              <li>{{ $t("social.google.steps.enable") }}</li>
              <li>{{ $t("social.google.steps.key") }}</li>
              <li>{{ $t("social.google.steps.share") }}</li>
            </ol>
            <UiAlert tone="info" :message="$t('social.google.freeNote')" />
          </div>
        </UiCard>
      </div>

      <!-- Guide -->
      <UiCard :title="$t('social.settings.guideTitle')" :subtitle="$t('social.settings.guideSubtitle')">
        <ol class="space-y-3 text-ui-small text-ui-text list-decimal pl-5 marker:text-ui-muted">
          <li>
            {{ $t("social.settings.guide.app") }}
            <a href="https://developers.facebook.com/apps" target="_blank" rel="noopener" class="inline-flex items-center gap-0.5 text-ui-accent hover:underline">developers.facebook.com/apps<ExternalLink class="w-3 h-3" /></a>
          </li>
          <li>
            {{ $t("social.settings.guide.explorer") }}
            <a href="https://developers.facebook.com/tools/explorer" target="_blank" rel="noopener" class="inline-flex items-center gap-0.5 text-ui-accent hover:underline">Graph API Explorer<ExternalLink class="w-3 h-3" /></a>
          </li>
          <li>
            {{ $t("social.settings.guide.permissions") }}
            <div class="flex flex-wrap gap-1 mt-1.5">
              <code v-for="p in PERMISSIONS" :key="p" class="text-ui-cap bg-ui-subtle border border-ui-line rounded px-1.5 py-0.5 break-all">{{ p }}</code>
            </div>
          </li>
          <li>{{ $t("social.settings.guide.generate") }}</li>
          <li>{{ $t("social.settings.guide.paste") }}</li>
        </ol>
        <UiAlert class="mt-4" tone="info" :message="$t('social.settings.freeNote')" />
      </UiCard>
    </div>
  </div>
</template>
