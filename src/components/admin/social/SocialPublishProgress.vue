<script setup>
// Progress of a post that is being sent (status "publishing"): a moving bar,
// the current step per target and the elapsed time. The list refreshes the
// post every few seconds; the clock here ticks locally in between.
import { computed, ref, onMounted, onBeforeUnmount } from "vue";
import { useI18n } from "vue-i18n";
import { Check, X, Loader2 } from "lucide-vue-next";

const props = defineProps({ post: { type: Object, required: true } });
const { t } = useI18n();

const progress = computed(() => props.post.publish_progress || null);
const steps = computed(() => progress.value?.steps || []);

const now = ref(Date.now());
let timer;
onMounted(() => (timer = setInterval(() => (now.value = Date.now()), 1000)));
onBeforeUnmount(() => clearInterval(timer));

const elapsedSeconds = computed(() => {
  const started = progress.value?.started_at ? Date.parse(progress.value.started_at) : NaN;
  return Number.isNaN(started) ? null : Math.max(0, Math.floor((now.value - started) / 1000));
});
const elapsed = computed(() => {
  const s = elapsedSeconds.value;
  if (s === null) return "";
  return s < 60 ? t("social.progress.seconds", { s }) : t("social.progress.minutes", { m: Math.floor(s / 60), s: s % 60 });
});

// Instagram's processing time is unknown, so that step creeps towards 90%
// instead of pretending to know; done/failed steps count as complete.
const percent = computed(() => {
  if (!steps.value.length) return 5;
  const rounds = progress.value?.rounds || 0;
  const share = (step) =>
    ({
      done: 1,
      failed: 1,
      preparing: 0.15,
      sending: 0.35,
      processing: 0.4 + 0.5 * (1 - Math.exp(-rounds / 10)),
    })[step.state] ?? 0.2;
  const total = steps.value.reduce((sum, step) => sum + share(step), 0) / steps.value.length;
  return Math.max(5, Math.min(97, Math.round(total * 100)));
});

const current = computed(() => steps.value.find((s) => !["done", "failed"].includes(s.state)) || null);

// Paused on Meta's hourly API limit: the job carries on by itself at retry_at.
const retryAt = computed(() => {
  const at = progress.value?.retry_at ? Date.parse(progress.value.retry_at) : NaN;
  return Number.isNaN(at) || at <= now.value ? null : new Date(at);
});
const headline = computed(() => {
  if (retryAt.value) return t("social.progress.rateLimited", { time: retryAt.value.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) });
  return current.value ? t(`social.progress.${current.value.state}`, { target: targetName(current.value.target) }) : t("social.progress.finishing");
});
const targetName = (target) => (target === "instagram" ? "Instagram" : "Facebook");
</script>

<template>
  <div class="social-progress space-y-1" role="status" :aria-label="headline">
    <div class="social-progress__track" role="progressbar" :aria-valuenow="percent" aria-valuemin="0" aria-valuemax="100">
      <div class="social-progress__bar" :class="{ 'social-progress__bar--paused': retryAt }" :style="{ width: `${percent}%` }" />
    </div>
    <p class="text-ui-cap" :class="retryAt ? 'text-ui-warn' : 'text-ui-ink'">
      {{ headline }}<span v-if="elapsed" class="text-ui-muted tabular-nums"> · {{ elapsed }}</span>
    </p>
    <div v-if="steps.length > 1" class="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span v-for="step in steps" :key="step.target" class="inline-flex items-center gap-1 text-ui-cap" :class="step.state === 'done' ? 'text-ui-ok' : step.state === 'failed' ? 'text-ui-bad' : 'text-ui-muted'">
        <Check v-if="step.state === 'done'" class="w-3 h-3" />
        <X v-else-if="step.state === 'failed'" class="w-3 h-3" />
        <Loader2 v-else class="w-3 h-3 animate-spin" />
        {{ targetName(step.target) }}
      </span>
    </div>
    <p v-if="current?.state === 'processing' && progress?.meta_status" class="text-ui-cap text-ui-faint line-clamp-1" :title="progress.meta_status">
      Meta: {{ progress.meta_status }}
    </p>
  </div>
</template>

<style scoped>
.social-progress {
  max-width: 260px;
}
.social-progress__track {
  height: 6px;
  border-radius: 999px;
  overflow: hidden;
  background: rgb(var(--ui-accent-soft));
}
.social-progress__bar {
  height: 100%;
  border-radius: inherit;
  background-color: rgb(var(--ui-accent));
  background-image: linear-gradient(-45deg, rgb(255 255 255 / 0.28) 25%, transparent 25%, transparent 50%, rgb(255 255 255 / 0.28) 50%, rgb(255 255 255 / 0.28) 75%, transparent 75%, transparent);
  background-size: 14px 14px;
  transition: width 0.6s ease;
}
@media (prefers-reduced-motion: no-preference) {
  .social-progress__bar {
    animation: social-progress-stripes 0.8s linear infinite;
  }
}
.social-progress__bar--paused {
  background-color: rgb(var(--ui-warn));
  animation: none;
}
@keyframes social-progress-stripes {
  from {
    background-position: 0 0;
  }
  to {
    background-position: 14px 0;
  }
}
</style>
