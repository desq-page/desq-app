<template>
  <NModal v-model:show="open" preset="card" :title="translate('Insert SmartArt')"
    :mask-closable="!busy" :close-on-esc="!busy" :closable="!busy" style="width: min(780px, calc(100vw - 24px))">
    <div class="smart-art-picker" @pointerdown.stop @pointerup.stop @keydown.stop @keyup.stop>
      <NSelect v-model:value="category" :disabled="busy" :options="categoryOptions" :aria-label="translate('Layout category')" />
      <div class="smart-art-layouts">
        <button v-for="layout in layouts" :key="layout.name" type="button"
          :aria-pressed="selected.name === layout.name" :disabled="busy" @click="selected = layout">
          <svg :viewBox="`0 0 ${artWidth} ${artHeight}`" aria-hidden="true">
            <template v-for="(part, index) in layout.parts" :key="index">
              <polygon v-if="part.points" :points="part.points.map(point => point.join(',')).join(' ')" :fill="part.color" />
              <ellipse v-else-if="part.form === 'ellipse'" :cx="part.x + part.w / 2" :cy="part.y + part.h / 2"
                :rx="part.w / 2" :ry="part.h / 2" :fill="part.color" :fill-opacity="part.opacity" />
              <rect v-else :x="part.x" :y="part.y" :width="part.w" :height="part.h" :fill="part.color" />
            </template>
          </svg>
          <span>{{ translate(layout.name) }}</span>
        </button>
      </div>
      <p v-if="error" role="alert">{{ translate(error) }}</p>
      <div class="smart-art-actions">
        <NButton :disabled="busy" @click="open = false">{{ translate('Cancel') }}</NButton>
        <NButton type="primary" :loading="busy" :disabled="inserted" @click="insert">
          {{ translate('Insert') }}
        </NButton>
      </div>
    </div>
  </NModal>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue';
import { NButton, NModal, NSelect } from 'naive-ui';
import { getFileInfo, getInfoUseGrid, getSlideInfo, getSlidesMasterView } from 'shared-vuejs/editor';
import { saveDexie } from 'shared-vuejs/api/dbutils';
import { addShapeRaw } from 'shared-vuejs/api/draw';
import { activeSlideHeight, activeSlideWidth } from 'shared-vuejs/api/slide';
import { flushPendingTextSave, hideEditor } from 'shared-vuejs/api/updateText';
import { translate } from '@/lib/i18n';
import { artHeight, artWidth, smartArtCategories, smartArtLayouts } from './smartArtLayouts';
import { diagramShape } from './smartArtShape';

const open = defineModel<boolean>('show', { required: true });
const allLayouts = smartArtLayouts;
const category = ref('all');
const categoryOptions = computed(() => [
  { label: translate('All layouts'), value: 'all' },
  ...smartArtCategories.map(group => ({ label: translate(group.name), value: group.name })),
]);
const layouts = computed(() => smartArtCategories.find(group => group.name === category.value)?.layouts ?? allLayouts);
const selected = shallowRef(allLayouts[0]);
const busy = ref(false);
const inserted = ref(false);
const error = ref('');
const fileId = getFileInfo()?.id;
const slideId = getSlideInfo()?.id;

watch(layouts, list => {
  if (!list.includes(selected.value)) selected.value = list[0];
});

async function insert() {
  if (busy.value || inserted.value) return;
  busy.value = true;
  error.value = '';
  try {
    await flushPendingTextSave();
    hideEditor();
    await flushPendingTextSave();
    const file = getFileInfo();
    if (!file?.id || file.id !== fileId || !slideId || getSlideInfo()?.id !== slideId ||
        getInfoUseGrid() || getSlidesMasterView()) {
      error.value = 'The active slide changed. Reopen SmartArt to insert the layout.';
      return;
    }
    addShapeRaw(diagramShape(selected.value, activeSlideWidth(file), activeSlideHeight(file)));
    inserted.value = true;
    await saveDexie();
    open.value = false;
  } catch (cause) {
    console.error('SmartArt insertion failed', cause);
    error.value = inserted.value ? 'SmartArt was inserted, but the slide could not be saved.' : 'Could not insert SmartArt.';
  } finally {
    busy.value = false;
  }
}
</script>

<style scoped>
.smart-art-picker { display: grid; gap: 14px; }
.smart-art-layouts {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(136px, 100%), 1fr));
  align-content: start;
  gap: 8px;
  min-height: 130px;
  max-height: min(48vh, 450px);
  overflow-y: auto;
  padding: 4px;
}
.smart-art-layouts button {
  display: grid;
  justify-items: center;
  align-content: start;
  gap: 6px;
  padding: 8px;
  border: 1px solid currentColor;
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.smart-art-layouts button[aria-pressed="true"] { border-color: #4F80D9; box-shadow: inset 0 0 0 1px #4F80D9; }
.smart-art-layouts button:focus-visible { outline: 2px solid #4F80D9; outline-offset: 1px; }
.smart-art-layouts svg { width: 100%; max-width: 150px; }
.smart-art-actions { display: flex; justify-content: flex-end; gap: 8px; }
</style>
