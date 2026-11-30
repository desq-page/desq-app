import { computed } from 'vue';
import { getShapeDeep } from 'shared-vuejs/editor';
import { piniaSelect } from '@/lib/common/store';
import { findSmartArtLayout } from '../Insertion/smartArtShape';

export const selectedSmartArt = computed(() => {
  const selection = piniaSelect();
  const format = selection.selShpFormat;
  if (selection.selShps.length !== 1 || !['group', 'diagram'].includes(format?.type)) return;
  const shape = getShapeDeep(format.id);
  if (!shape) return;
  const layout = findSmartArtLayout(shape);
  if (layout || shape.type === 'diagram') return { shape, layout };
});
