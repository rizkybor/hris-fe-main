<script setup>
import { ref, computed, watch } from "vue";
import { useI18n } from "vue-i18n";
import { UiModal, UiInput, UiSelect, UiButton, UiAlert } from "@/components/ui";
import LeadChoiceField from "./LeadChoiceField.vue";
import { leadStatusOptions, leadSourceOptions } from "./leadStatus";
import { useLeadStore } from "@/stores/lead";
import { useToastStore } from "@/stores/toast";
import { errorMessage } from "@/helpers/errorHelper";

// A lead typed in by hand: an Instagram DM, a WhatsApp chat, a referral,
// someone met at an event. Same phone/email as an existing lead → offer to
// open that one instead (or add anyway).
const open = defineModel("open", { type: Boolean, default: false });
const emit = defineEmits(["created", "open-lead"]);

const { t } = useI18n();
const store = useLeadStore();
const toast = useToastStore();

const FIELDS = ["name", "category", "location", "contact_name", "contact_role", "contact_phone", "contact_email", "phone", "email", "website", "notes"];
const blank = () => ({ ...Object.fromEntries(FIELDS.map((k) => [k, ""])), source: "instagram", status: "interested" });
const form = ref(blank());
const errors = ref({});
const saving = ref(false);
const duplicate = ref(null);

watch(open, (v) => {
  if (v) {
    form.value = blank();
    errors.value = {};
    duplicate.value = null;
  }
});
// Editing the contact clears the duplicate warning.
watch(
  () => [form.value.contact_phone, form.value.contact_email, form.value.phone, form.value.email],
  () => (duplicate.value = null)
);

const statusOptions = computed(() => leadStatusOptions().filter((o) => o.value !== "deal"));
const sourceOptions = computed(() => leadSourceOptions(store.filterOptions.sources));

async function save(force = false) {
  saving.value = true;
  errors.value = {};
  try {
    const payload = Object.fromEntries(Object.entries(form.value).map(([k, v]) => [k, typeof v === "string" ? v.trim() || null : v]));
    const lead = await store.createLead({ ...payload, force });
    toast.success(t("leads.create.saved"));
    open.value = false;
    emit("created", lead);
  } catch (err) {
    if (err?.response?.status === 409) {
      duplicate.value = err.response.data.data;
    } else {
      errors.value = err?.response?.data?.errors || {};
      toast.error(t("common.toast.error"), errorMessage(err, ""));
    }
  } finally {
    saving.value = false;
  }
}

function openDuplicate() {
  open.value = false;
  emit("open-lead", duplicate.value);
}

const err = (key) => (errors.value[key] ? errors.value[key].join(", ") : "");
</script>

<template>
  <UiModal v-model:open="open" :title="$t('leads.create.title')" :description="$t('leads.create.hint')" size="lg">
    <form id="lead-create-form" class="grid grid-cols-1 md:grid-cols-2 gap-3" @submit.prevent="save()">
      <div v-if="duplicate" class="md:col-span-2 space-y-2">
        <UiAlert tone="warn" :message="$t('leads.create.duplicate', { name: duplicate.name })" />
        <div class="flex flex-wrap gap-2">
          <UiButton size="sm" variant="secondary" @click="openDuplicate">{{ $t("leads.create.openExisting") }}</UiButton>
          <UiButton size="sm" variant="ghost" :loading="saving" @click="save(true)">{{ $t("leads.create.addAnyway") }}</UiButton>
        </div>
      </div>
      <UiInput v-model="form.name" :label="$t('leads.create.name')" :placeholder="$t('leads.create.namePlaceholder')" required :error="err('name')" class="md:col-span-2" />
      <LeadChoiceField v-model="form.source" :options="sourceOptions" :label="$t('leads.fields.source')" :error="err('source')" />
      <UiSelect v-model="form.status" :options="statusOptions" :label="$t('leads.fields.status')" />
      <UiInput v-model="form.contact_name" :label="$t('leads.contact.name')" :error="err('contact_name')" />
      <UiInput v-model="form.contact_role" :label="$t('leads.contact.role')" :placeholder="$t('leads.contact.rolePlaceholder')" :error="err('contact_role')" />
      <UiInput v-model="form.contact_phone" :label="$t('leads.contact.phone')" :error="err('contact_phone')" />
      <UiInput v-model="form.contact_email" type="email" :label="$t('leads.contact.email')" :error="err('contact_email')" />
      <UiInput v-model="form.category" :label="$t('leads.fields.category')" :error="err('category')" />
      <UiInput v-model="form.location" :label="$t('leads.fields.location')" :error="err('location')" />
      <UiInput v-model="form.phone" :label="$t('leads.create.businessPhone')" :error="err('phone')" />
      <UiInput v-model="form.website" type="url" :label="$t('leads.fields.website')" placeholder="https://" :error="err('website')" />
      <UiInput v-model="form.notes" :label="$t('leads.fields.notes')" :placeholder="$t('leads.create.notesPlaceholder')" :rows="3" :error="err('notes')" class="md:col-span-2" />
    </form>
    <template #footer="{ close }">
      <div class="flex justify-end gap-2 w-full">
        <UiButton variant="secondary" @click="close">{{ $t("common.actions.cancel") }}</UiButton>
        <UiButton type="submit" form="lead-create-form" :loading="saving && !duplicate">{{ $t("leads.create.save") }}</UiButton>
      </div>
    </template>
  </UiModal>
</template>
