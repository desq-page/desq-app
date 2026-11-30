import { computed, ref } from 'vue';
import { piniaInfo, piniaSelect, piniaSlides } from '@/lib/common/store';

export const chartId = ref<string>();
export const showChart = ref(false);

export const selectedChartId = computed(() => {
  const selection = piniaSelect();
  const shape = selection.selShpFormat;
  if (selection.selShps.length === 1 && shape?.type === 'chart' && !shape.locked) return shape.id;
});

export function openChart(id?: string) {
  if (showChart.value || piniaSlides().masterView || piniaInfo().useGrid) return;
  chartId.value = id;
  showChart.value = true;
}
