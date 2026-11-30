<template>
  <NModal v-model:show="open" preset="card" :title="translate(shapeId ? 'Edit Chart' : 'Insert Chart')"
    :mask-closable="!busy" :close-on-esc="!busy" :closable="!busy" style="width: min(1040px, calc(100vw - 24px))">
    <div v-if="draft" class="chart-editor" @pointerdown.stop @pointerup.stop @keydown="handleKeyDown" @keyup.stop @paste.stop>
      <div class="chart-settings">
        <label>{{ translate('Chart type') }}
          <NSelect v-model:value="draft.type" :options="typeOptions" />
        </label>
        <label>{{ translate('Chart title') }} <input v-model="draft.title" class="chart-title" /></label>
        <label>{{ translate('Legend') }}
          <NSelect v-model:value="draft.legend" :options="legendOptions" />
        </label>
        <label v-if="canStack(draft.type)">{{ translate('Grouping') }}
          <NSelect v-model:value="draft.grouping" :options="groupOptions" />
        </label>
        <label v-if="draft.type === 'doughnut'">{{ translate('Hole size (%)') }}
          <input v-model.number="draft.hole" type="number" min="10" max="90" />
        </label>
        <label class="check"><input v-model="draft.labels" type="checkbox" />{{ translate('Show data labels') }}</label>
        <template v-if="['line', 'scatter'].includes(draft.type)">
          <label class="check"><input v-model="draft.markers" type="checkbox" />{{ translate('Show markers') }}</label>
          <label class="check"><input v-model="draft.smooth" type="checkbox" />{{ translate('Smooth lines') }}</label>
        </template>
        <template v-if="!isCircular(draft.type) && draft.type !== 'radar'">
          <label class="check"><input v-model="draft.xVisible" type="checkbox" />{{ translate('Show category / X axis') }}</label>
          <label class="check"><input v-model="draft.yVisible" type="checkbox" />{{ translate('Show value / Y axis') }}</label>
          <label class="check"><input v-model="draft.gridlines" type="checkbox" />{{ translate('Show gridlines') }}</label>
          <label>{{ translate('Category / X axis title') }} <input v-model="draft.xTitle" /></label>
          <label>{{ translate('Value / Y axis title') }} <input v-model="draft.yTitle" /></label>
        </template>
        <template v-if="!isCircular(draft.type)">
          <label>{{ translate('Value axis minimum') }} <input v-model="draft.min" inputmode="decimal" :placeholder="translate('Auto')" /></label>
          <label>{{ translate('Value axis maximum') }} <input v-model="draft.max" inputmode="decimal" :placeholder="translate('Auto')" /></label>
        </template>
        <label v-if="canTrend(draft.type) && (!canStack(draft.type) || draft.grouping === 'standard')" class="check">
          <input v-model="draft.trendline" type="checkbox" />{{ translate('Show linear trendline') }}
        </label>
      </div>
      <div class="chart-preview-wrap">
        <div ref="preview" class="chart-preview" :aria-label="translate('Chart preview')" />
        <output v-if="dragValue !== null" class="drag-value">{{ dragValue }}</output>
      </div>
      <div class="chart-data">
        <div class="chart-actions">
          <NButton size="small" :disabled="draft.categories.length >= 1000" @click="addChartRow(draft)">
            {{ translate(xy ? 'Add point' : 'Add category') }}
          </NButton>
          <NButton size="small" :disabled="draft.series.length >= 100 || isCircular(draft.type)" @click="addChartSeries(draft)">
            {{ translate('Add series') }}
          </NButton>
        </div>
        <div class="chart-grid">
          <table :aria-label="translate('Chart data')">
            <thead><tr>
              <th scope="col">{{ translate(xy ? 'Point' : 'Category') }}</th>
              <th v-for="(series, s) in draft.series" :key="s" scope="col" :colspan="fields.length">
                <div class="series-heading">
                  <input v-model="series.color" type="color" :aria-label="`${translate('Series color')} ${s + 1}`" />
                  <input v-model="series.name" :aria-label="`${translate('Series name')} ${s + 1}`" />
                  <NButton size="tiny" :disabled="draft.series.length <= 1" @click="draft.series.splice(s, 1)"
                    :aria-label="`${translate('Remove series')} ${s + 1}`">×</NButton>
                </div>
              </th>
              <th scope="col"><span class="visually-hidden">{{ translate('Remove row') }}</span></th>
            </tr>
            <tr v-if="xy">
              <th></th>
              <template v-for="(_, s) in draft.series" :key="s">
                <th v-for="field in fields" :key="field.key" scope="col">{{ translate(field.label) }}</th>
              </template>
              <th></th>
            </tr></thead>
            <tbody>
              <tr v-for="(_, row) in draft.categories" :key="row">
                <th scope="row">
                  <template v-if="xy">{{ row + 1 }}</template>
                  <input v-else v-model="draft.categories[row]" :aria-label="`${translate('Category')} ${row + 1}`" />
                </th>
                <template v-for="(series, s) in draft.series" :key="s">
                  <td v-for="field in fields" :key="field.key">
                    <input v-model="series[field.key][row]" inputmode="decimal"
                      :data-chart-cell="`${s}-${row}-${field.key}`"
                      :aria-label="`${series.name}, ${translate(field.label)} ${row + 1}`"
                      @focus="highlight(s, row)" @paste="pasteCells($event, s, row, field.key)" />
                  </td>
                </template>
                <td><NButton size="tiny" :disabled="draft.categories.length <= 1" @click="removeChartRow(draft, row)"
                  :aria-label="`${translate('Remove row')} ${row + 1}`">×</NButton></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      <p v-if="message || validation.error" class="chart-message" role="alert">{{ translate(message || validation.error) }}</p>
    </div>
    <p v-else>{{ translate('This chart layout cannot be edited in DESQ.') }}</p>
    <template #footer>
      <div class="chart-actions chart-footer">
        <NButton :disabled="busy" @click="open = false">{{ translate('Cancel') }}</NButton>
        <NButton type="primary" :loading="busy" :disabled="!validation.chart || committed || unchanged" @click="apply">
          {{ translate(shapeId ? 'Apply changes' : 'Insert') }}
        </NButton>
      </div>
    </template>
  </NModal>
</template>

<script setup>
import { computed, onScopeDispose, ref, watch } from 'vue';
import { NButton, NModal, NSelect } from 'naive-ui';
import { init } from 'echarts';
import { getFileInfo, getInfoUseGrid, getShapeDeep, getSlideInfo, getSlidesMasterView, updateShape } from 'shared-vuejs/editor';
import { saveDexie } from 'shared-vuejs/api/dbutils';
import { addShapeRaw } from 'shared-vuejs/api/draw';
import { activeSlideHeight, activeSlideWidth } from 'shared-vuejs/api/slide';
import { flushPendingTextSave, hideEditor } from 'shared-vuejs/api/updateText';
import { translate } from '@/lib/i18n';
import { addChartRow, addChartSeries, canStack, canTrend, chartTypes, compileChart, isCircular,
  isXY, readChart, removeChartRow, sampleChart } from './chartEditor.mjs';

const props = defineProps({ shapeId: String });
const open = defineModel('show', { required: true });
const fileId = getFileInfo()?.id;
const slideId = getSlideInfo()?.id;
const sourceShape = props.shapeId ? getShapeDeep(props.shapeId) : undefined;
const sourceGraphic = JSON.stringify(sourceShape?.graphic);
const original = props.shapeId ? readChart(sourceShape) : null;
const draft = ref(props.shapeId ? original && {
  ...original, categories: [...original.categories],
  series: original.series.map((series, sourceIndex) => ({
    ...series, sourceIndex, values: [...series.values], x: [...series.x], sizes: [...series.sizes],
  })),
} : sampleChart());
const baseline = JSON.stringify(draft.value);
const unchanged = computed(() => !!props.shapeId && JSON.stringify(draft.value) === baseline);
const preview = ref();
const busy = ref(false);
const committed = ref(false);
const message = ref('');
const xy = computed(() => isXY(draft.value?.type));
const fields = computed(() => [
  ...(xy.value ? [{ key: 'x', label: 'X' }] : []),
  { key: 'values', label: xy.value ? 'Y' : 'Value' },
  ...(draft.value?.type === 'bubble' ? [{ key: 'sizes', label: 'Size' }] : []),
]);
const options = values => values.map(([value, label]) => ({ value, label: translate(label) }));
const typeOptions = computed(() => options(chartTypes));
const legendOptions = computed(() => options([['none', 'None'], ['top', 'Top'], ['bottom', 'Bottom'],
  ['left', 'Left'], ['right', 'Right']]));
const groupOptions = computed(() => options([['standard', 'Standard'], ['stacked', 'Stacked'],
  ['percentStacked', '100% stacked']]));
const validation = computed(() => {
  if (!draft.value) return {};
  try {
    return { chart: compileChart(draft.value, sourceShape, original) };
  } catch (error) {
    return { error: error.message };
  }
});

let chart;
let observer;
let highlighted;
let drag;
const dragValue = ref(null);

function cancelDrag() {
  drag = undefined;
  dragValue.value = null;
}

function handleKeyDown(event) {
  if (event.key === 'Escape' && !drag) return;
  event.stopPropagation();
  if (event.key === 'Escape') {
    event.preventDefault();
    cancelDrag();
  }
}

function dragMove(event) {
  if (!drag || !chart) return;
  const pixel = drag.horizontal ? event.offsetX : event.offsetY;
  if (Math.abs(pixel - drag.start) < 3 && dragValue.value === null) return;
  const value = chart.convertFromPixel(drag.horizontal ? { xAxisIndex: 0 } : { yAxisIndex: 0 }, pixel);
  if (Number.isFinite(value)) dragValue.value = Number(value.toPrecision(5));
}
function pointIndexes(seriesIndex) {
  const series = draft.value.series[seriesIndex];
  return xy.value ? series?.values.flatMap((v, i) => v.trim() && series.x[i].trim() ? [i] : []) : null;
}

function pasteCells(event, seriesIndex, row, fieldKey) {
  const text = event.clipboardData?.getData('text/plain');
  if (!text || !/[\t\n]/.test(text.trimEnd())) return;
  event.preventDefault();
  const rows = text.trimEnd().split(/\r?\n/).map(line => line.split('\t'));
  const columns = draft.value.series.flatMap(series => fields.value.map(field => series[field.key]));
  const start = seriesIndex * fields.value.length + fields.value.findIndex(field => field.key === fieldKey);
  if (row + rows.length > 1000 || rows.some(values => start + values.length > columns.length)) {
    message.value = 'The pasted values exceed the data sheet. Add series first to paste more columns.';
    return;
  }
  while (draft.value.categories.length < row + rows.length) addChartRow(draft.value);
  rows.forEach((values, index) => values.forEach((value, column) => {
    columns[start + column][row + index] = value;
  }));
  message.value = '';
}

function highlight(seriesIndex, row) {
  if (!chart || !validation.value.chart) return;
  if (highlighted) chart.dispatchAction({ type: 'downplay', ...highlighted });
  const radar = draft.value.type === 'radar';
  const dataIndex = radar ? seriesIndex : pointIndexes(seriesIndex)?.indexOf(row) ?? row;
  if (dataIndex < 0) return;
  highlighted = { seriesIndex: radar ? 0 : seriesIndex, dataIndex };
  chart.dispatchAction({ type: 'highlight', ...highlighted });
}

watch(preview, element => {
  observer?.disconnect();
  chart?.dispose();
  chart = undefined;
  if (!element) return;
  chart = init(element, null, { renderer: 'svg' });
  chart.on('click', 'series', ({ seriesIndex, dataIndex }) => {
    const radar = draft.value.type === 'radar';
    const series = radar ? dataIndex : seriesIndex;
    const row = radar ? 0 : pointIndexes(series)?.[dataIndex] ?? dataIndex;
    element.closest('.chart-editor')?.querySelector(`[data-chart-cell="${series}-${row}-values"]`)?.focus();
  });
  chart.on('mousedown', 'series', ({ seriesIndex, dataIndex, event }) => {
    const { type, grouping } = draft.value;
    if (busy.value || grouping !== 'standard' || !['column', 'bar', 'line', 'area', 'scatter', 'bubble'].includes(type)) return;
    const horizontal = type === 'bar';
    const row = pointIndexes(seriesIndex)?.[dataIndex] ?? dataIndex;
    drag = { seriesIndex, row, horizontal, start: horizontal ? event.offsetX : event.offsetY };
  });
  chart.getZr().on('mousemove', dragMove);
  chart.getZr().on('mouseup', event => {
    if (!drag) return;
    dragMove(event);
    if (dragValue.value !== null) draft.value.series[drag.seriesIndex].values[drag.row] = String(dragValue.value);
    cancelDrag();
  });
  chart.getZr().on('globalout', cancelDrag);
  chart.on('dblclick', 'title', () => element.closest('.chart-editor')?.querySelector('.chart-title')?.focus());
  observer = new ResizeObserver(() => chart?.resize());
  observer.observe(element);
}, { flush: 'post' });

watch([preview, validation], ([, result]) => {
  if (!chart) return;
  highlighted = undefined;
  cancelDrag();
  if (result.chart) chart.setOption({ ...result.chart.chartData,
    ...(result.chart.chartData.title && { title: { ...result.chart.chartData.title, triggerEvent: true } }),
  }, { notMerge: true });
  else chart.clear();
}, { flush: 'post' });

onScopeDispose(() => { observer?.disconnect(); chart?.dispose(); });

watch(() => draft.value?.type, (type, previous) => {
  if (!props.shapeId && isCircular(type) && !isCircular(previous) && JSON.stringify(draft.value.series) === JSON.stringify(sampleChart().series))
    draft.value.series.splice(1);
});

async function apply() {
  if (!validation.value.chart || busy.value || committed.value || unchanged.value) return;
  const chartShape = validation.value.chart;
  busy.value = true;
  message.value = '';
  try {
    await flushPendingTextSave();
    hideEditor();
    await flushPendingTextSave();
    const file = getFileInfo();
    const current = props.shapeId ? getShapeDeep(props.shapeId) : undefined;
    if (!file?.id || file.id !== fileId || !slideId || getSlideInfo()?.id !== slideId ||
      getInfoUseGrid() || getSlidesMasterView() || (props.shapeId && (current?.type !== 'chart' || current.locked || JSON.stringify(current.graphic) !== sourceGraphic))) {
      message.value = 'The chart or active slide changed. Reopen the editor to try again.';
      return;
    }
    if (current) {
      updateShape({ ...chartShape, id: current.id }, current.id);
    } else {
      const slideWidth = activeSlideWidth(file);
      const slideHeight = activeSlideHeight(file);
      const w = Math.min(650, slideWidth * .8);
      const h = Math.min(w * .62, slideHeight * .72);
      addShapeRaw({ ...chartShape, x: (slideWidth - w) / 2, y: (slideHeight - h) / 2, w, h });
    }
    committed.value = true;
    await saveDexie();
    open.value = false;
  } catch (error) {
    console.error('Chart save failed', error);
    message.value = committed.value ? 'The chart changed, but the slide could not be saved.' : 'Could not save the chart.';
  } finally {
    busy.value = false;
  }
}
</script>

<style scoped>
.chart-editor { display: grid; grid-template-columns: minmax(210px, .36fr) minmax(0, 1fr); gap: 12px; max-height: 68vh; overflow: auto; }
.chart-settings { display: grid; gap: 8px; align-content: start; max-height: 300px; overflow: auto; padding: 3px; }
.chart-settings label { display: grid; gap: 2px; }
.chart-settings .check { display: flex; gap: 6px; align-items: center; }
.chart-preview-wrap { position: relative; min-width: 0; }
.drag-value { position: absolute; top: 8px; right: 8px; padding: 4px 8px; border-radius: 4px; background: #182842; color: #fff; pointer-events: none; }
.chart-preview { height: 300px; min-width: 0; border-radius: 6px; background: #fff; }
.chart-data, .chart-message { grid-column: 1 / -1; }
.chart-grid { max-height: 240px; overflow: auto; margin-top: 8px; }
.chart-grid table { border-collapse: collapse; min-width: 100%; }
.chart-grid th, .chart-grid td { padding: 3px; text-align: start; }
.chart-grid input { min-width: 65px; }
.series-heading, .chart-actions { display: flex; align-items: center; gap: 8px; }
.chart-footer { justify-content: flex-end; }
input:not([type=checkbox]):not([type=color]) { width: 100%; padding: 4px 6px; color: inherit; background: transparent; border: 1px solid #8791a1; border-radius: 4px; font: inherit; }
input[type=color] { width: 24px; min-width: 24px; padding: 0; border: 0; }
input:focus-visible { outline: 2px solid #4f80d9; outline-offset: 1px; }
.visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
@media (max-width: 640px) { .chart-editor { grid-template-columns: minmax(0, 1fr); } }
</style>
