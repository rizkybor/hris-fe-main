import { computed, ref, unref, watch } from "vue";

/**
 * Long lists in a fixed-height scroll box: renders `step` rows more than
 * fit, and adds the next `step` as the box is scrolled near its bottom.
 * Bind `onScroll` with @scroll.capture on the wrapper (the scroller may be
 * an inner element, e.g. UiTable's own box).
 */
export function useScrollLoad(source, { step = 7 } = {}) {
  const count = ref(step * 2);
  const list = computed(() => unref(source) || []);
  watch(list, () => (count.value = step * 2));

  const items = computed(() => list.value.slice(0, count.value));
  const total = computed(() => list.value.length);
  const hasMore = computed(() => count.value < total.value);

  const onScroll = (event) => {
    const el = event.target;
    if (hasMore.value && el.scrollTop + el.clientHeight >= el.scrollHeight - 48) count.value += step;
  };

  return { items, total, hasMore, onScroll };
}
