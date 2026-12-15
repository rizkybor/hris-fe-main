<script setup>
import { ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { Handshake } from "lucide-vue-next";
import { UiModal, UiInput, UiButton } from "@/components/ui";
import { useLeadStore } from "@/stores/lead";
import { useToastStore } from "@/stores/toast";
import { useLookupStore } from "@/stores/lookups";
import { invalidate } from "@/composables/useStaleFetch";
import { errorMessage } from "@/helpers/errorHelper";

const props = defineProps({ lead: { type: Object, default: null } });
const open = defineModel("open", { type: Boolean, default: false });
const emit = defineEmits(["converted"]);

const { t } = useI18n();
const router = useRouter();
const store = useLeadStore();
const toast = useToastStore();
const lookups = useLookupStore();

const form = ref({});
const errors = ref({});
const saving = ref(false);

watch(
  () => [props.lead, open.value],
  () => {
    if (!props.lead || !open.value) return;
    const l = props.lead;
    form.value = {
      name: l.name,
      pic_name: "",
      pic_phone: (l.phone || "").slice(0, 20),
      email: l.email || "",
      address: l.address || "",
      field: l.category || "",
      notes: [l.notes, l.maps_url].filter(Boolean).join("\n"),
    };
    errors.value = {};
  },
  { immediate: true }
);

async function submit() {
  saving.value = true;
  errors.value = {};
  try {
    const payload = Object.fromEntries(Object.entries(form.value).filter(([, v]) => v !== ""));
    const lead = await store.convertToClient(props.lead.id, payload);
    lookups.invalidate("clients");
    invalidate("clients");
    emit("converted", lead);
    open.value = false;
    toast.push({
      type: "success",
      title: t("leads.convert.done"),
      action: lead.client ? { label: t("leads.convert.openClient"), handler: () => router.push({ name: "admin.clients.detail", params: { id: lead.client.id } }) } : null,
    });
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
  <UiModal v-model:open="open" :title="$t('leads.convert.title')" :description="$t('leads.convert.description')">
    <form id="lead-convert-form" class="grid grid-cols-1 md:grid-cols-2 gap-4" @submit.prevent="submit">
      <UiInput v-model="form.name" :label="$t('leads.convert.clientName')" required :error="err('name')" class="md:col-span-2" />
      <UiInput v-model="form.pic_name" :label="$t('leads.convert.picName')" required :error="err('pic_name')" />
      <UiInput v-model="form.pic_phone" :label="$t('leads.convert.picPhone')" required :error="err('pic_phone')" />
      <UiInput v-model="form.email" :label="$t('leads.convert.email')" type="email" :error="err('email')" class="md:col-span-2" />
      <UiInput v-model="form.field" :label="$t('leads.fields.category')" :error="err('field')" class="md:col-span-2" />
      <UiInput v-model="form.address" :label="$t('leads.fields.address')" :rows="2" :error="err('address')" class="md:col-span-2" />
      <UiInput v-model="form.notes" :label="$t('leads.fields.notes')" :rows="3" :error="err('notes')" class="md:col-span-2" />
    </form>
    <template #footer="{ close }">
      <div class="flex justify-end gap-2 w-full">
        <UiButton variant="secondary" @click="close">{{ $t("common.actions.cancel") }}</UiButton>
        <UiButton type="submit" form="lead-convert-form" :icon="Handshake" :loading="saving">{{ $t("leads.convert.submit") }}</UiButton>
      </div>
    </template>
  </UiModal>
</template>
