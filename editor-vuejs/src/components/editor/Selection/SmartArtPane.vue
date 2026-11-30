<template>
  <DialogBase title="Format Shape" :sub-tabbar-items="subTabbarItems" shapeOnly>
    <div v-if="selectedSmartArt?.layout" class="smart-art-controls" @keyup.stop @paste.stop>
      <label>
        {{ translate('Layout') }}
        <NSelect v-model:value="layoutName" :disabled="disabled" :options="layoutOptions" filterable :virtual-scroll="false"
          :aria-label="translate('SmartArt layout')" />
      </label>
      <h3>{{ translate('Items') }}</h3>
      <ol class="smart-art-items">
        <li v-for="(item, index) in items" :key="item.id">
          <NInput v-model:value="item.text" type="textarea" :autosize="{ minRows: 1, maxRows: 5 }"
            :disabled="disabled" :aria-label="`${translate('Item')} ${index + 1}`" />
          <div class="item-controls">
            <NButton size="tiny" :disabled="disabled || index === 0" :aria-label="translate('Move item up')"
              :title="translate('Move item up')" @click="move(index, -1)">↑</NButton>
            <NButton size="tiny" :disabled="disabled || index === items.length - 1" :aria-label="translate('Move item down')"
              :title="translate('Move item down')" @click="move(index, 1)">↓</NButton>
            <NButton size="tiny" :disabled="disabled || items.length === 1" :aria-label="translate('Remove item')"
              :title="translate('Remove item')" @click="items.splice(index, 1)">×</NButton>
          </div>
        </li>
      </ol>
      <div class="smart-art-actions">
        <NButton size="small" :disabled="disabled || items.length >= 24" @click="addItem">
          {{ translate('Add item') }}
        </NButton>
        <NButton size="small" :disabled="busy || !dirty" @click="reset">
          {{ translate('Reset') }}
        </NButton>
        <NButton size="small" type="primary" :loading="busy" :disabled="disabled || !dirty" @click="apply">
          {{ translate('Apply') }}
        </NButton>
      </div>
      <p v-if="error" role="alert">{{ translate(error) }}</p>
    </div>
    <p v-else-if="selectedSmartArt">{{ translate('Layout and item editing is available for SmartArt inserted in DESQ.') }}</p>
  </DialogBase>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NButton, NInput, NSelect } from 'naive-ui';
import { getFileInfo, getInfoUseGrid, getShapeDeep, getSlideInfo, getSlidesMasterView, updateShape } from 'shared-vuejs/editor';
import { cleanupAnim } from 'shared-vuejs/api/animUtils';
import { saveDexie } from 'shared-vuejs/api/dbutils';
import { flushPendingTextSave } from 'shared-vuejs/api/updateText';
import { genId } from 'shared-vuejs/api/utility';
import DialogBase from '@/components/common/Layouts/DialogBase.vue';
import { translate } from '@/lib/i18n';
import { smartArtCategories, smartArtLayouts } from '../Insertion/smartArtLayouts';
import { smartArtItems, smartArtUpdate, type SmartArtItem } from '../Insertion/smartArtShape';
import { subTabbarItems } from './ShapeTabbarOptions';
import { selectedSmartArt } from './smartArtSelection';

const layoutName = ref('');
const items = ref<SmartArtItem[]>([]);
const busy = ref(false);
const error = ref('');
const baseline = ref('');
const dirty = computed(() => baseline.value !== JSON.stringify([layoutName.value, items.value]));
const disabled = computed(() => busy.value || selectedSmartArt.value?.shape.locked || getInfoUseGrid() || getSlidesMasterView());
const layoutOptions = computed(() => smartArtCategories.map(category => ({
  type: 'group' as const, label: translate(category.name), key: category.name,
  children: category.layouts.map(layout => ({ label: translate(layout.name), value: layout.name })),
})));

function reset() {
  const selected = selectedSmartArt.value;
  layoutName.value = selected?.layout?.name ?? '';
  items.value = selected?.layout ? smartArtItems(selected.shape, selected.layout) : [];
  baseline.value = JSON.stringify([layoutName.value, items.value]);
  error.value = '';
}
watch(() => selectedSmartArt.value, (next, previous) => {
  if (next?.shape.id !== previous?.shape.id || !dirty.value) reset();
}, { immediate: true });

function addItem() {
  items.value.push({ id: genId(), text: translate('New item') });
}

function move(index: number, direction: number) {
  const [item] = items.value.splice(index, 1);
  items.value.splice(index + direction, 0, item);
}

async function apply() {
  const selected = selectedSmartArt.value;
  const layout = smartArtLayouts.find(layout => layout.name === layoutName.value);
  if (!selected?.layout || !layout || !items.value.length || disabled.value || !dirty.value) return;
  const fileId = getFileInfo()?.id;
  const slideId = getSlideInfo()?.id;
  const { id } = selected.shape;
  const draft = items.value.map(item => ({ ...item }));
  const expected = baseline.value;
  busy.value = true;
  error.value = '';
  try {
    await flushPendingTextSave();
    const shape = getShapeDeep(id);
    const currentLayout = selectedSmartArt.value?.layout;
    if (!shape || shape.locked || !currentLayout || selectedSmartArt.value?.shape.id !== id ||
        getFileInfo()?.id !== fileId || getSlideInfo()?.id !== slideId || getInfoUseGrid() || getSlidesMasterView() ||
        JSON.stringify([currentLayout.name, smartArtItems(shape, currentLayout)]) !== expected) {
      error.value = 'The diagram changed. Reset the editor to load the current items.';
      return;
    }
    const patch = smartArtUpdate(shape, currentLayout, layout, draft);
    const retained = new Set(patch.children.map(child => child.id));
    updateShape(patch, id);
    if (getSlideInfo()?.timing && shape.children.some(child => !retained.has(child.id))) cleanupAnim();
    reset();
    await saveDexie();
  } catch (cause) {
    console.error('SmartArt change failed', cause);
    error.value = 'Could not save SmartArt changes.';
  } finally {
    busy.value = false;
  }
}
</script>

<style scoped>
.smart-art-controls { display: grid; gap: 10px; padding-block: 10px; }
.smart-art-controls label { display: grid; gap: 4px; }
.smart-art-controls h3 { margin: 0; font-size: inherit; }
.smart-art-items { display: grid; gap: 8px; margin: 0; padding-inline-start: 20px; }
.smart-art-items li::marker { font-variant-numeric: tabular-nums; }
.item-controls, .smart-art-actions { display: flex; flex-wrap: wrap; gap: 4px; }
.item-controls { justify-content: flex-end; margin-top: 3px; }
.smart-art-actions { position: sticky; bottom: 0; padding: 6px 0; background: #f8f8f8; }
</style>
