<script setup>
import { ref, watch, computed } from "vue";
import { useI18n } from "vue-i18n";
import { MapPin, Phone, Globe, Star, MessageCircle, ExternalLink, Save, Handshake, Mail, UserRound } from "lucide-vue-next";
import { UiDrawer, UiInput, UiSelect, UiButton, UiBadge, UiChips } from "@/components/ui";
import CrmActivityPanel from "@/components/admin/crm/CrmActivityPanel.vue";
import LeadChoiceField from "./LeadChoiceField.vue";
import { useLeadStore } from "@/stores/lead";
import { useToastStore } from "@/stores/toast";
import { errorMessage } from "@/helpers/errorHelper";
import { can } from "@/helpers/permissionHelper";
import { leadStatusOptions, whatsappUrl, mailtoUrl, websiteBadge, statusChanged, QUALIFICATION_ITEMS, leadSourceOptions, lostReasonOptions } from "./leadStatus";

const props = defineProps({
  lead: { type: Object, default: null },
  // "detail" or "activity": which tab opens first.
  initialTab: { type: String, default: "detail" },
});
const open = defineModel("open", { type: Boolean, default: false });
const emit = defineEmits(["saved", "convert"]);

const { t } = useI18n();
const store = useLeadStore();
const toast = useToastStore();

const form = ref({});
const tab = ref("detail");
const tabOptions = computed(() => [
  { value: "detail", label: t("crm.activity.detailTab") },
  { value: "activity", label: t("crm.activity.tab") },
]);
const errors = ref({});
const saving = ref(false);
// The decision maker (owner / purchasing manager): who the follow-ups are with.
const CONTACT_FIELDS = ["contact_name", "contact_role", "contact_phone", "contact_email", "contact_linkedin"];

watch(
  () => [props.lead, open.value],
  () => {
    if (!props.lead) return;
    const { name, phone, email, category, location, address, status, notes, qualification, source, lost_reason, lost_note } = props.lead;
    form.value = {
      name, phone: phone || "", email: email || "", category: category || "", location: location || "", address: address || "", status, notes: notes || "",
      source: source || "", lost_reason: lost_reason || "", lost_note: lost_note || "",
      ...Object.fromEntries(CONTACT_FIELDS.map((k) => [k, props.lead[k] || ""])),
      qualification: Object.fromEntries(QUALIFICATION_ITEMS.map((k) => [k, !!qualification?.[k]])),
    };
    errors.value = {};
  },
  { immediate: true }
);
// Each opening starts on the requested tab.
watch(
  () => [props.lead?.id, open.value],
  () => open.value && (tab.value = props.initialTab),
  { immediate: true }
);

// Logging the first contact moves a new lead to "Contacted" on the server:
// show that here and in the list behind the drawer.
function onLogged(activity) {
  const status = activity?.subject?.status;
  if (!status || status === props.lead.status) return;
  const updated = { ...props.lead, status, status_changed_at: activity.subject.status_changed_at };
  const i = store.leadsData.items.findIndex((l) => l.id === updated.id);
  if (i !== -1) store.leadsData.items[i] = updated;
  form.value.status = status;
  toast.info(t("crm.activity.statusMoved"));
  emit("saved", updated);
}

const statusOptions = computed(() => leadStatusOptions());
const sourceOptions = computed(() => leadSourceOptions(store.filterOptions.sources));
const reasonOptions = computed(() => lostReasonOptions(store.filterOptions.lost_reasons));

// Qualification checklist: 3+ of 4 ticked while not yet "Berkualitas" → suggest moving it.
const qualificationScore = computed(() => QUALIFICATION_ITEMS.filter((k) => form.value.qualification?.[k]).length);
const suggestQualified = computed(() => qualificationScore.value >= 3 && ["new", "contacted", "interested"].includes(form.value.status));
const canEdit = computed(() => can("leads-edit"));

async function save() {
  saving.value = true;
  errors.value = {};
  try {
    // Only send email when it changed, so a site-found email keeps its source.
    const payload = { ...form.value, email: form.value.email.trim() || null };
    [...CONTACT_FIELDS, "source", "lost_reason", "lost_note"].forEach((k) => (payload[k] = payload[k].trim() || null));
    // A reason only means something on a lost lead (the API drops it otherwise).
    if (payload.status !== "not_interested") ["lost_reason", "lost_note"].forEach((k) => delete payload[k]);
    if ((props.lead.email || null) === payload.email) delete payload.email;
    const lead = await store.updateLead(props.lead.id, payload);
    toast.success(t("leads.edit.saved"));
    emit("saved", lead);
    open.value = false;
  } catch (err) {
    errors.value = err?.response?.data?.errors || {};
    toast.error(t("common.toast.error"), errorMessage(err, ""));
  } finally {
    saving.value = false;
  }
}

const err = (key) => (errors.value[key] ? errors.value[key].join(", ") : "");
</script>

<template>
  <UiDrawer v-model:open="open" :title="lead?.name || $t('leads.edit.title')" :description="lead ? [lead.category, lead.location].filter(Boolean).join(' · ') : ''">
    <div v-if="lead" class="space-y-5">
      <!-- Scraped info (read only) -->
      <div class="rounded-ui-card border border-ui-line bg-ui-subtle/40 p-4 space-y-2 text-ui-small">
        <div class="flex items-center gap-2 flex-wrap">
          <UiBadge :tone="websiteBadge(lead)?.tone || 'ok'" dot>{{ websiteBadge(lead)?.label || $t("leads.list.websiteYes") }}</UiBadge>
          <span v-if="lead.rating" class="inline-flex items-center gap-1 text-ui-muted"><Star class="w-3.5 h-3.5" /> {{ lead.rating }} · {{ lead.review_count }} {{ $t("leads.fields.reviews").toLowerCase() }}</span>
          <UiBadge v-if="lead.client" tone="accent"><Handshake class="w-3 h-3 mr-1 inline" />{{ lead.client.name }}</UiBadge>
        </div>
        <p v-if="lead.contact_name" class="flex gap-2 text-ui-ink"><UserRound class="w-4 h-4 shrink-0 mt-0.5 text-ui-muted" /><span>{{ lead.contact_name }}<span v-if="lead.contact_role" class="text-ui-muted"> · {{ lead.contact_role }}</span></span></p>
        <p v-if="lead.address" class="flex gap-2 text-ui-muted"><MapPin class="w-4 h-4 shrink-0 mt-0.5" />{{ lead.address }}</p>
        <p v-if="lead.phone" class="flex gap-2 text-ui-muted"><Phone class="w-4 h-4 shrink-0 mt-0.5" />{{ lead.phone }}</p>
        <p v-if="lead.email" class="flex gap-2 text-ui-muted break-all"><Mail class="w-4 h-4 shrink-0 mt-0.5" />{{ lead.email }}<span class="text-ui-faint">· {{ $t(`leads.email.source.${lead.email_source || "manual"}`) }}</span></p>
        <p v-if="lead.website" class="flex gap-2 text-ui-muted break-all"><Globe class="w-4 h-4 shrink-0 mt-0.5" /><a :href="lead.website" target="_blank" rel="noopener" class="hover:underline">{{ lead.website }}</a></p>
        <div class="flex flex-wrap gap-2 pt-1">
          <UiButton v-if="whatsappUrl(lead)" size="sm" variant="secondary" :icon="MessageCircle" :href="whatsappUrl(lead)" target="_blank" rel="noopener">{{ $t("leads.list.whatsapp") }}</UiButton>
          <UiButton v-if="mailtoUrl(lead)" size="sm" variant="secondary" :icon="Mail" :href="mailtoUrl(lead)">{{ $t("leads.list.email") }}</UiButton>
          <UiButton v-if="lead.contact_linkedin" size="sm" variant="secondary" :icon="ExternalLink" :href="lead.contact_linkedin" target="_blank" rel="noopener">LinkedIn</UiButton>
          <UiButton v-if="lead.maps_url" size="sm" variant="secondary" :icon="ExternalLink" :href="lead.maps_url" target="_blank" rel="noopener">{{ $t("leads.list.openMaps") }}</UiButton>
          <UiButton v-if="can('leads-convert') && !lead.client_id" size="sm" variant="secondary" :icon="Handshake" @click="emit('convert', lead)">{{ $t("leads.list.convert") }}</UiButton>
        </div>
        <p class="text-ui-cap text-ui-faint pt-1">{{ $t("leads.edit.scrapedNote") }}</p>
      </div>

      <UiChips v-model="tab" :options="tabOptions" />

      <CrmActivityPanel v-if="tab === 'activity'" :lead-id="lead.id" :can-write="canEdit" compact @logged="onLogged" />

      <form v-show="tab === 'detail'" id="lead-edit-form" class="grid grid-cols-1 md:grid-cols-2 gap-4" @submit.prevent="save">
        <UiSelect v-model="form.status" :options="statusOptions" :label="$t('leads.fields.status')" :hint="statusChanged(lead)?.title || ''" :disabled="!canEdit" :error="err('status')" class="md:col-span-2" />
        <fieldset v-if="form.status === 'not_interested'" class="md:col-span-2 rounded-ui-card border border-ui-line p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
          <legend class="px-1 text-ui-small font-medium text-ui-ink">{{ $t("leads.lost.title") }}</legend>
          <p class="md:col-span-2 text-ui-cap text-ui-muted -mt-1">{{ $t("leads.lost.hint") }}</p>
          <LeadChoiceField v-model="form.lost_reason" :options="reasonOptions" :label="$t('leads.lost.reason')" :empty-label="$t('leads.lost.pick')" :disabled="!canEdit" :error="err('lost_reason')" />
          <UiInput v-model="form.lost_note" :label="$t('leads.lost.note')" :placeholder="$t('leads.lost.notePlaceholder')" :disabled="!canEdit" :error="err('lost_note')" />
        </fieldset>
        <fieldset class="md:col-span-2 rounded-ui-card border border-ui-line p-4 space-y-2.5">
          <legend class="px-1 text-ui-small font-medium text-ui-ink">{{ $t("leads.qualification.title") }} · <span class="tabular-nums text-ui-muted">{{ qualificationScore }}/{{ QUALIFICATION_ITEMS.length }}</span></legend>
          <p class="text-ui-cap text-ui-muted">{{ $t("leads.qualification.hint") }}</p>
          <label v-for="item in QUALIFICATION_ITEMS" :key="item" class="flex items-start gap-2.5 text-ui-small text-ui-text cursor-pointer">
            <input v-model="form.qualification[item]" type="checkbox" class="w-4 h-4 mt-0.5 rounded accent-[rgb(var(--ui-ink))]" :disabled="!canEdit" />
            <span>{{ $t(`leads.qualification.items.${item}`) }}</span>
          </label>
          <div v-if="suggestQualified && canEdit" class="flex flex-wrap items-center gap-2 pt-1">
            <span class="text-ui-cap text-ui-accent">{{ $t("leads.qualification.suggest") }}</span>
            <UiButton size="sm" variant="secondary" @click="form.status = 'qualified'">{{ $t("leads.qualification.markQualified") }}</UiButton>
          </div>
        </fieldset>
        <fieldset class="md:col-span-2 rounded-ui-card border border-ui-line p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
          <legend class="px-1 text-ui-small font-medium text-ui-ink">{{ $t("leads.contact.title") }}</legend>
          <p class="md:col-span-2 text-ui-cap text-ui-muted -mt-1">{{ $t("leads.contact.hint") }}</p>
          <UiInput v-model="form.contact_name" :label="$t('leads.contact.name')" :disabled="!canEdit" :error="err('contact_name')" />
          <UiInput v-model="form.contact_role" :label="$t('leads.contact.role')" :placeholder="$t('leads.contact.rolePlaceholder')" :disabled="!canEdit" :error="err('contact_role')" />
          <UiInput v-model="form.contact_phone" :label="$t('leads.contact.phone')" :hint="$t('leads.contact.phoneHint')" :disabled="!canEdit" :error="err('contact_phone')" />
          <UiInput v-model="form.contact_email" type="email" :label="$t('leads.contact.email')" :disabled="!canEdit" :error="err('contact_email')" />
          <UiInput v-model="form.contact_linkedin" type="url" :label="$t('leads.contact.linkedin')" placeholder="https://www.linkedin.com/in/…" :disabled="!canEdit" :error="err('contact_linkedin')" class="md:col-span-2" />
        </fieldset>
        <UiInput v-model="form.notes" :label="$t('leads.fields.notes')" :rows="7" :disabled="!canEdit" :error="err('notes')" class="md:col-span-2" />
        <UiInput v-model="form.name" :label="$t('leads.fields.name')" required :disabled="!canEdit" :error="err('name')" class="md:col-span-2" />
        <UiInput v-model="form.phone" :label="$t('leads.fields.phone')" :disabled="!canEdit" :error="err('phone')" />
        <UiInput v-model="form.email" type="email" :label="$t('leads.fields.email')" :hint="lead.has_website && !lead.email && lead.email_checked_at ? $t('leads.email.notFoundHint') : $t('leads.email.manualHint')" :disabled="!canEdit" :error="err('email')" />
        <UiInput v-model="form.category" :label="$t('leads.fields.category')" :disabled="!canEdit" :error="err('category')" />
        <UiInput v-model="form.location" :label="$t('leads.fields.location')" :disabled="!canEdit" :error="err('location')" />
        <LeadChoiceField v-model="form.source" :options="sourceOptions" :label="$t('leads.fields.source')" :hint="$t('leads.sourceHint')" :disabled="!canEdit" :error="err('source')" />
        <UiInput v-model="form.address" :label="$t('leads.fields.address')" :rows="2" :disabled="!canEdit" :error="err('address')" class="md:col-span-2" />
      </form>
    </div>

    <template #footer="{ close }">
      <div class="flex justify-end gap-2 w-full">
        <UiButton variant="secondary" @click="close">{{ $t("common.actions.cancel") }}</UiButton>
        <UiButton v-if="canEdit && tab === 'detail'" type="submit" form="lead-edit-form" :icon="Save" :loading="saving">{{ $t("leads.edit.save") }}</UiButton>
      </div>
    </template>
  </UiDrawer>
</template>
