<script setup>
// Edits one set of follow-up texts (WhatsApp + email subject/body): a
// category's own (empty = the default is used) or the default set itself.
// Placeholder chips insert at the cursor of the last focused field, and the
// preview shows the text filled in for an example lead.
import { computed, nextTick, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { MessageCircle, Mail, RotateCcw, CopyPlus, Save, Sparkles } from "lucide-vue-next";
import { UiModal, UiInput, UiButton } from "@/components/ui";
import { useAuthStore } from "@/stores/auth";
import { fillLeadTemplate } from "./leadStatus";
import { firstName } from "@/utils/personName";

const open = defineModel("open", { type: Boolean, default: false });
const props = defineProps({
  // "category": empty fields fall back to `fallback`; "default": the default set.
  mode: { type: String, default: "category" },
  title: { type: String, default: "" },
  category: { type: String, default: "" },
  value: { type: Object, default: () => ({}) },
  // Text used when a field is empty (category: the defaults; default: the built-in).
  fallback: { type: Object, default: () => ({}) },
  placeholders: { type: Object, default: () => ({}) },
  // Ready-made sets ("Sistem order (B2B)", "Website (UMKM)") to start from.
  presets: { type: Array, default: () => [] },
  company: { type: String, default: "" },
  companyWebsite: { type: String, default: "" },
  saving: { type: Boolean, default: false },
});
const emit = defineEmits(["save"]);

const { t } = useI18n();
const auth = useAuthStore();

const FIELDS = ["wa_template", "email_subject", "email_template"];
const form = ref({ wa_template: "", email_subject: "", email_template: "" });

watch(open, (isOpen) => {
  if (!isOpen) return;
  form.value = Object.fromEntries(FIELDS.map((f) => [f, props.value?.[f] || ""]));
  last.value = null;
});

// --- Placeholder insert ------------------------------------------------------------
const fieldsEl = ref(null);
const last = ref(null); // { field, el }
const onFocus = (event) => {
  const field = event.target?.closest("[data-field]")?.dataset.field;
  if (field) last.value = { field, el: event.target };
};
const insert = async (token) => {
  const target = last.value || { field: "wa_template", el: fieldsEl.value?.querySelector('[data-field="wa_template"] textarea') };
  const el = target.el;
  const text = form.value[target.field] || "";
  const start = el?.selectionStart ?? text.length;
  const end = el?.selectionEnd ?? text.length;
  form.value[target.field] = text.slice(0, start) + token + text.slice(end);
  await nextTick();
  el?.focus();
  el?.setSelectionRange?.(start + token.length, start + token.length);
};

// --- Preview -------------------------------------------------------------------------
const sample = computed(() => ({
  name: t("leads.templates.sample.name"),
  category: props.category || t("leads.templates.sample.category"),
  location: t("leads.templates.sample.location"),
  address: t("leads.templates.sample.address"),
  website: "",
  has_website: false,
}));
const effective = (field) => form.value[field]?.trim() || props.fallback?.[field] || "";
const preview = computed(() => {
  const context = { sender: firstName(auth.user?.name), company: props.company, companyWebsite: props.companyWebsite };
  return {
    wa: fillLeadTemplate(effective("wa_template"), sample.value, context),
    subject: fillLeadTemplate(effective("email_subject"), sample.value, context),
    body: fillLeadTemplate(effective("email_template"), sample.value, context),
  };
});

const usePreset = (preset) => (form.value = Object.fromEntries(FIELDS.map((f) => [f, preset[f] || ""])));

const copyFallback = () => (form.value = Object.fromEntries(FIELDS.map((f) => [f, form.value[f]?.trim() ? form.value[f] : props.fallback?.[f] || ""])));
const resetToFallback = () => (form.value = Object.fromEntries(FIELDS.map((f) => [f, props.fallback?.[f] || ""])));

const save = () => emit("save", Object.fromEntries(FIELDS.map((f) => [f, form.value[f]?.trim() || null])));

const emptyHint = computed(() => (props.mode === "category" ? t("leads.templates.useDefaultHint") : t("leads.templates.useBuiltInHint")));
</script>

<template>
  <UiModal v-model:open="open" :title="title" :description="mode === 'category' ? $t('leads.templates.categoryHint') : $t('leads.templates.defaultHint')" size="lg">
    <div class="space-y-5">
      <div>
        <p class="text-ui-cap font-medium text-ui-muted mb-1.5">{{ $t("leads.templates.placeholders") }}</p>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="(label, token) in placeholders"
            :key="token"
            type="button"
            class="ui-press h-7 px-2 rounded-ui-control border border-ui-line bg-ui-subtle text-ui-cap font-mono text-ui-ink hover:border-ui-accent hover:text-ui-accent"
            :title="label"
            @mousedown.prevent
            @click="insert(token)"
          >
            {{ token }}
          </button>
        </div>
        <p class="text-ui-cap text-ui-faint mt-1.5">{{ $t("leads.templates.placeholdersHint") }}</p>
      </div>

      <div v-if="presets.length">
        <p class="text-ui-cap font-medium text-ui-muted mb-1.5">{{ $t("leads.templates.presets") }}</p>
        <div class="flex flex-wrap gap-1.5">
          <UiButton v-for="p in presets" :key="p.key" size="sm" variant="secondary" :icon="Sparkles" @click="usePreset(p)">{{ p.label }}</UiButton>
        </div>
        <p class="text-ui-cap text-ui-faint mt-1.5">{{ $t("leads.templates.presetsHint") }}</p>
      </div>

      <div ref="fieldsEl" class="space-y-4" @focusin="onFocus">
        <div data-field="wa_template">
          <UiInput v-model="form.wa_template" :rows="6" :label="$t('leads.templates.wa')" :placeholder="fallback.wa_template" :hint="emptyHint" />
        </div>
        <div data-field="email_subject">
          <UiInput v-model="form.email_subject" :label="$t('leads.templates.emailSubject')" :placeholder="fallback.email_subject" />
        </div>
        <div data-field="email_template">
          <UiInput v-model="form.email_template" :rows="9" :label="$t('leads.templates.emailBody')" :placeholder="fallback.email_template" />
        </div>
      </div>

      <div class="space-y-3">
        <p class="text-ui-small font-medium text-ui-ink">{{ $t("leads.templates.preview") }}</p>
        <div class="rounded-ui-control border border-ui-line p-3">
          <p class="flex items-center gap-1.5 text-ui-cap font-medium text-ui-ok mb-1.5"><MessageCircle class="w-3.5 h-3.5" />WhatsApp</p>
          <p class="text-ui-small text-ui-text whitespace-pre-line break-words">{{ preview.wa || "—" }}</p>
        </div>
        <div class="rounded-ui-control border border-ui-line p-3">
          <p class="flex items-center gap-1.5 text-ui-cap font-medium text-ui-info mb-1.5"><Mail class="w-3.5 h-3.5" />Email</p>
          <p class="text-ui-small font-medium text-ui-ink break-words">{{ preview.subject || "—" }}</p>
          <p class="text-ui-small text-ui-text whitespace-pre-line break-words mt-1.5">{{ preview.body || "—" }}</p>
        </div>
        <p class="text-ui-cap text-ui-faint">{{ $t("leads.templates.previewHint") }}</p>
      </div>
    </div>

    <template #footer="{ close }">
      <div class="flex flex-col-reverse sm:flex-row sm:items-center gap-2 w-full">
        <UiButton v-if="mode === 'category'" variant="ghost" :icon="CopyPlus" @click="copyFallback">{{ $t("leads.templates.copyDefault") }}</UiButton>
        <UiButton v-else variant="ghost" :icon="RotateCcw" @click="resetToFallback">{{ $t("leads.templates.resetBuiltIn") }}</UiButton>
        <div class="flex gap-2 sm:ml-auto">
          <UiButton variant="secondary" class="flex-1 sm:flex-none" @click="close">{{ $t("common.actions.cancel") }}</UiButton>
          <UiButton :icon="Save" class="flex-1 sm:flex-none" :loading="saving" @click="save">{{ $t("leads.templates.save") }}</UiButton>
        </div>
      </div>
    </template>
  </UiModal>
</template>
