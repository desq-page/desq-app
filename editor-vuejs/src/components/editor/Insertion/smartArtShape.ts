import { getPrstInfo } from 'shared-vuejs/api/shapeImportUtils';
import { genId, nodeAsArray } from 'shared-vuejs/api/utility';
import { getRunText } from 'shared-vuejs/api/lib-text-run-text';
import { editorColor } from 'shared-vuejs/api/document-compiler-colors';
import { translate } from '@/lib/i18n';
import { artHeight, artWidth, isItemPart, partsForItems, smartArtLayouts, type SmartArtLayout } from './smartArtLayouts';

export interface SmartArtItem { id: string; text: string }

export function findSmartArtLayout(shape: any) {
  if (shape?.type !== 'group') return;
  if (shape.smartArtLayout) return smartArtLayouts.find(layout => layout.name === shape.smartArtLayout);
  // Diagrams inserted before layout metadata used the preset name and shape order.
  return smartArtLayouts.find(layout => (layout.name === shape.name || translate(layout.name) === shape.name) &&
    shape.children?.length === layout.parts.length &&
    layout.parts.every((part, index) => part.form === shape.children[index].type));
}

function itemText(child: any): string {
  return nodeAsArray(child.txBody?.p).map(p => nodeAsArray(p.r)
    .map(run => run.$_otag === 'br' ? '\n' : getRunText(run)).join('')).join('\n');
}

export function smartArtItems(shape: any, layout: SmartArtLayout): SmartArtItem[] {
  return shape.children.flatMap((child, index) =>
    (child.smartArtRole ? child.smartArtRole === 'item' : !!layout.parts[index] && isItemPart(layout.parts[index]))
      ? [{ id: child.id, text: itemText(child) }] : []);
}

function paragraphs(text: string, first: any) {
  return text.split('\n').map(line => ({
    id: genId(), pPr: first?.pPr, endParaRPr: first?.endParaRPr,
    r: [{ t: line, rPr: nodeAsArray(first?.r)[0]?.rPr ?? first?.endParaRPr }],
  }));
}

export function smartArtUpdate(shape: any, currentLayout: SmartArtLayout, layout: SmartArtLayout, items: SmartArtItem[]) {
  const initial = smartArtItems(shape, currentLayout);
  const sameLayout = currentLayout === layout;
  const textOnly = sameLayout && initial.length === items.length && initial.every((item, i) => item.id === items[i].id);
  const byId = new Map(items.map(item => [item.id, item.text]));
  const children = textOnly ? shape.children.map((child, index) => {
    const item = byId.has(child.id);
    const existingText = itemText(child);
    const text = byId.get(child.id);
    return {
      ...child, smartArtRole: item ? 'item' : child.smartArtRole || (currentLayout.parts[index] ? 'decoration' : undefined),
      ...(item && text !== existingText && {
        txBody: { ...child.txBody, p: paragraphs(text!, nodeAsArray(child.txBody?.p)[0]) },
      }),
    };
  }) : diagramChildren(layout, shape.w, shape.h, items);
  return {
    id: shape.id, smartArtLayout: layout.name, children,
    ...(!sameLayout && (shape.name === currentLayout.name || shape.name === translate(currentLayout.name)) &&
      { name: translate(layout.name) }),
  };
}

export function diagramShape(layout: SmartArtLayout, slideWidth: number, slideHeight: number) {
  const scale = Math.min(slideWidth * .86 / artWidth, slideHeight * .8 / artHeight, 1.5);
  const w = artWidth * scale;
  const h = artHeight * scale;
  return {
    type: 'group', name: translate(layout.name), smartArtLayout: layout.name,
    x: (slideWidth - w) / 2, y: (slideHeight - h) / 2, w, h,
    children: diagramChildren(layout, w, h),
  };
}

function diagramChildren(layout: SmartArtLayout, width: number, height: number, items?: SmartArtItem[]) {
  const scaleX = width / artWidth;
  const scaleY = height / artHeight;
  let index = 0;
  const parts = items ? partsForItems(layout, items.length) : layout.parts;
  return parts.map(part => {
    const isItem = isItemPart(part);
    const item = isItem ? items?.[index++] : undefined;
    const w = part.w * scaleX;
    const h = part.h * scaleY;
    const prstGeom = part.form === 'polygon' ? undefined : { $_prst: part.form, avLst: {} };
    const geometry = prstGeom && getPrstInfo(prstGeom, w, h);
    const d = part.points
      ? part.points.map(([x, y], pointIndex) => `${pointIndex ? 'L' : 'M'}${((x - part.x) * scaleX).toFixed(3)},${((y - part.y) * scaleY).toFixed(3)}`).join(' ') + ' Z'
      : geometry?.d;
    const { uniClr } = editorColor(part.color);
    const solidFill = { uniClr: {
      ...uniClr,
      ...(part.opacity !== undefined && { alpha: { $_val: Math.round(part.opacity * 100000) } }),
    } };
    const textSize = Math.round(Math.min(16 * Math.min(scaleX, scaleY), w / 8, h / 3) * 100);
    return {
      id: item?.id || genId(), $_otag: 'sp', type: part.form, name: translate(part.label || 'Connector'),
      smartArtRole: isItem ? 'item' : 'decoration',
      x: part.x * scaleX, y: part.y * scaleY, w, h, d,
      ...(prstGeom && { prstGeom }),
      ...(geometry?.pathTransform && { pathTransform: geometry.pathTransform }),
      solidFill, ln: { noFill: true },
      ...(part.label && {
        txBody: {
          bodyPr: { $_anchor: 'ctr', $_lIns: 0, $_rIns: 0, $_tIns: 0, $_bIns: 0 },
          p: paragraphs(item?.text ?? translate(part.label), {
            pPr: { $_algn: 'ctr' }, r: [{ rPr: {
              $_sz: textSize, solidFill: editorColor(part.darkText ? '#233852' : '#FFFFFF'),
            } }],
          }),
        },
      }),
    };
  });
}
