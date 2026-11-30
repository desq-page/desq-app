type Point = [number, number];
type Form = 'rect' | 'ellipse' | 'polygon';

export interface Part {
  form: Form;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  points?: Point[];
  label?: string;
  darkText?: boolean;
  opacity?: number;
  decoration?: boolean;
}

export const artWidth = 600;
export const artHeight = 360;

const palette = ['#2452A4', '#10685F', '#68449A', '#A04720', '#24618C', '#8B3E69'];
const connector = '#64748B';
const picture = '#DDE7F4';

function box(x: number, y: number, w: number, h: number, label: string, index = 0, form: Form = 'rect'): Part {
  return { x, y, w, h, label, form, color: palette[index % palette.length] };
}

function polygon(points: Point[], color: string): Part {
  const x = Math.min(...points.map(point => point[0]));
  const y = Math.min(...points.map(point => point[1]));
  return {
    form: 'polygon', x, y, points, color,
    w: Math.max(...points.map(point => point[0])) - x,
    h: Math.max(...points.map(point => point[1])) - y,
  };
}

function link([x, y]: Point, [endX, endY]: Point, arrow = false): Part {
  const length = Math.hypot(endX - x, endY - y);
  const alongX = (endX - x) / length;
  const alongY = (endY - y) / length;
  const point = (distance: number, offset: number): Point =>
    [x + alongX * distance - alongY * offset, y + alongY * distance + alongX * offset];
  const head = Math.min(15, length / 2);
  const points = arrow
    ? [point(0, -3), point(length - head, -3), point(length - head, -10), point(length, 0),
      point(length - head, 10), point(length - head, 3), point(0, 3)]
    : [point(0, -3), point(length, -3), point(length, 3), point(0, 3)];
  return polygon(points, connector);
}

function radial(count: number, cycle: boolean, form: Form = 'ellipse', direction = 1): Part[] {
  const centers: Point[] = Array.from({ length: count }, (_, index) => {
    const angle = direction * index * Math.PI * 2 / count - Math.PI / 2;
    return [300 + 205 * Math.cos(angle), 180 + 122 * Math.sin(angle)];
  });
  const links = centers.map((point, index) => {
    if (!cycle) return link([300, 180], point);
    const next = centers[(index + 1) % count];
    const length = Math.hypot(next[0] - point[0], next[1] - point[1]);
    const trim = 61 / length;
    const between = ([x, y]: Point, [toX, toY]: Point): Point =>
      [x + (toX - x) * trim, y + (toY - y) * trim];
    return link(between(point, next), between(next, point), true);
  });
  const nodes = centers.map(([x, y], index) =>
    box(x - 58, y - 34, 116, 68, `${cycle ? 'Stage' : 'Idea'} ${index + 1}`, index + 1, form));
  return [...links, ...nodes, ...(!cycle ? [box(232, 137, 136, 86, 'Main idea', 0, 'ellipse')] : [])];
}

function rows(labels: string[], numbered = false): Part[] {
  const height = Math.min(68, 285 / labels.length);
  return labels.flatMap((label, index) => {
    const y = (360 - labels.length * (height + 10) + 10) / 2 + index * (height + 10);
    return numbered
      ? [{ ...box(76, y, 72, height, String(index + 1), index, 'ellipse'), decoration: true }, box(166, y, 358, height, label, index)]
      : [box(76, y, 448, height, label, index)];
  });
}

function grid(columns: number, rows: number, label: string, count = columns * rows): Part[] {
  const w = 492 / columns;
  const h = 272 / rows;
  return Array.from({ length: count }, (_, index) =>
    box(54 + index % columns * w, 44 + Math.floor(index / columns) * h, w - 12, h - 12, `${label} ${index + 1}`, index));
}

function process(count: number, mode: 'flow' | 'chevron' | 'steps'): Part[] {
  const step = 540 / count;
  const parts = Array.from({ length: count }, (_, index) => {
    const x = 30 + index * step;
    const y = mode === 'steps' ? 246 - index * 53 : 140;
    const node = box(x, y, step - 26, 76, `Step ${index + 1}`, index);
    if (mode === 'chevron') {
      const end = x + step - 5;
      const shape = polygon([[x, y], [end - 21, y], [end, y + 38], [end - 21, y + 76],
        [x, y + 76], [x + 21, y + 38]], node.color);
      return { ...shape, label: node.label };
    }
    return node;
  });
  if (mode === 'chevron') return parts;
  const links = parts.slice(1).map((node, index) => {
    const previous = parts[index];
    return link([previous.x + previous.w, previous.y + 38], [node.x, node.y + 38], true);
  });
  return [...links, ...parts];
}

function tree(levels: number[], horizontal = false): Part[] {
  const layers = levels.map((count, depth) => Array.from({ length: count }, (_, index) => {
    const x = horizontal ? 100 + depth * 200 : 600 * (index + .5) / count;
    const y = horizontal ? 360 * (index + .5) / count : 180 + (depth - (levels.length - 1) / 2) * 120;
    return box(x - 61, y - 25, 122, 50, depth ? `Team ${index + 1}` : 'Leader', depth + index);
  }));
  const links = layers.slice(1).flatMap((nodes, depth) => nodes.map((node, index) => {
    const parents = layers[depth];
    const parent = parents[Math.floor(index * parents.length / nodes.length)];
    return horizontal
      ? link([parent.x + parent.w, parent.y + 25], [node.x, node.y + 25])
      : link([parent.x + 61, parent.y + parent.h], [node.x + 61, node.y]);
  }));
  return [...links, ...layers.flat()];
}

function pyramid(count: number, inverted = false): Part[] {
  const height = 270 / count;
  const halfWidth = (level: number) => 45 + 206 * (inverted ? count - level : level) / count;
  return Array.from({ length: count }, (_, index) => {
    const y = 45 + index * height;
    const top = halfWidth(index);
    const bottom = halfWidth(index + 1);
    const shape = polygon([[300 - top, y], [300 + top, y], [300 + bottom, y + height - 5],
      [300 - bottom, y + height - 5]], palette[index]);
    return { ...shape, label: `Level ${index + 1}` };
  });
}

function pictures(count: number, stacked = false): Part[] {
  const w = stacked ? 140 : 500 / count - 12;
  return Array.from({ length: count }, (_, index) => {
    const x = stacked ? 80 : 50 + index * 500 / count;
    const y = stacked ? 33 + index * 102 : 64;
    const frame = { ...box(x, y, w, stacked ? 88 : 172, 'Image', index), color: picture, darkText: true, decoration: true };
    return [frame, stacked ? box(234, y, 286, 88, `Caption ${index + 1}`, index)
      : box(x, 246, w, 50, `Caption ${index + 1}`, index)];
  }).flat();
}

const venn = (three: boolean): Part[] => [
  box(114, three ? 48 : 77, 210, 210, 'Group A', 0, 'ellipse'),
  box(276, three ? 48 : 77, 210, 210, 'Group B', 1, 'ellipse'),
  ...(three ? [box(195, 135, 210, 210, 'Group C', 2, 'ellipse')] : []),
].map(part => ({ ...part, opacity: .84 }));

const compare: Part[] = [
  box(40, 123, 218, 114, 'Option A', 0),
  box(342, 123, 218, 114, 'Option B', 1),
  { ...box(265, 145, 70, 70, 'vs.', 2, 'ellipse'), decoration: true },
];

export interface SmartArtLayout {
  name: string;
  parts: Part[];
}

export const smartArtCategories: { name: string; layouts: SmartArtLayout[] }[] = [
  { name: 'List', layouts: [
    { name: 'Vertical Block List', parts: rows(['First item', 'Second item', 'Third item']) },
    { name: 'Numbered List', parts: rows(['First item', 'Second item', 'Third item', 'Fourth item'], true) },
    { name: 'Horizontal Block List', parts: grid(4, 1, 'Item') },
    { name: 'Grouped List', parts: grid(3, 2, 'Item') },
    { name: 'Two-Column List', parts: grid(2, 3, 'Item') },
  ] },
  { name: 'Process', layouts: [
    { name: 'Basic Process', parts: process(3, 'flow') },
    { name: 'Four-Step Process', parts: process(4, 'flow') },
    { name: 'Chevron Process', parts: process(4, 'chevron') },
    { name: 'Extended Chevron Process', parts: process(5, 'chevron') },
    { name: 'Ascending Steps', parts: process(4, 'steps') },
  ] },
  { name: 'Cycle', layouts: [
    { name: 'Three-Stage Cycle', parts: radial(3, true) },
    { name: 'Four-Stage Cycle', parts: radial(4, true) },
    { name: 'Five-Stage Cycle', parts: radial(5, true) },
    { name: 'Block Cycle', parts: radial(4, true, 'rect', -1) },
  ] },
  { name: 'Hierarchy', layouts: [
    { name: 'Organization Chart', parts: tree([1, 3, 4]) },
    { name: 'Simple Hierarchy', parts: tree([1, 3]) },
    { name: 'Binary Hierarchy', parts: tree([1, 2, 4]) },
    { name: 'Horizontal Hierarchy', parts: tree([1, 2, 4], true) },
  ] },
  { name: 'Relationship', layouts: [
    { name: 'Basic Radial', parts: radial(4, false) },
    { name: 'Expanded Radial', parts: radial(6, false) },
    { name: 'Two-Set Venn', parts: venn(false) },
    { name: 'Three-Set Venn', parts: venn(true) },
    { name: 'Opposing Ideas', parts: compare },
  ] },
  { name: 'Matrix', layouts: [
    { name: 'Quadrant Matrix', parts: grid(2, 2, 'Quadrant') },
    { name: 'Nine-Cell Matrix', parts: grid(3, 3, 'Cell') },
    { name: 'Twelve-Cell Matrix', parts: grid(4, 3, 'Cell') },
  ] },
  { name: 'Pyramid', layouts: [
    { name: 'Basic Pyramid', parts: pyramid(3) },
    { name: 'Inverted Pyramid', parts: pyramid(3, true) },
    { name: 'Four-Level Pyramid', parts: pyramid(4) },
    { name: 'Five-Level Pyramid', parts: pyramid(5) },
  ] },
  { name: 'Picture', layouts: [
    { name: 'Picture Pair', parts: pictures(2) },
    { name: 'Picture Strip', parts: pictures(3) },
    { name: 'Four-Picture Strip', parts: pictures(4) },
    { name: 'Picture List', parts: pictures(3, true) },
  ] },
];

export const smartArtLayouts = smartArtCategories.flatMap(category => category.layouts);

export const isItemPart = (part: Part) => !!part.label && !part.decoration;

function resizedParts(layout: SmartArtLayout, count: number): Part[] {
  if (layout.parts.filter(isItemPart).length === count) return layout.parts;
  const category = smartArtCategories.find(group => group.layouts.includes(layout))?.name;
  if (count === 1 && !['List', 'Picture', 'Matrix', 'Pyramid'].includes(category ?? ''))
    return [box(194, 138, 212, 84, 'Item')];
  switch (category) {
    case 'List':
      if (layout.name === 'Vertical Block List' || layout.name === 'Numbered List')
        return rows(Array.from({ length: count }, () => 'Item'), layout.name === 'Numbered List');
      return grid(Math.min(count, layout.name === 'Two-Column List' ? 2 : 4),
        Math.ceil(count / (layout.name === 'Two-Column List' ? 2 : 4)), 'Item', count);
    case 'Process':
      return process(count, layout.name.includes('Chevron') ? 'chevron' : layout.name === 'Ascending Steps' ? 'steps' : 'flow');
    case 'Cycle':
      if (count === 2) return [
        link([200, 163], [400, 163], true), link([400, 197], [200, 197], true),
        box(80, 141, 120, 78, 'Stage 1', 0, layout.name === 'Block Cycle' ? 'rect' : 'ellipse'),
        box(400, 141, 120, 78, 'Stage 2', 1, layout.name === 'Block Cycle' ? 'rect' : 'ellipse'),
      ];
      return radial(count, true, layout.name === 'Block Cycle' ? 'rect' : 'ellipse', layout.name === 'Block Cycle' ? -1 : 1);
    case 'Hierarchy': {
      const second = Math.min(count - 1, layout.name === 'Binary Hierarchy' ? 2 : 3);
      return tree([1, second, count - second - 1].filter(Boolean), layout.name === 'Horizontal Hierarchy');
    }
    case 'Relationship':
      if (layout.name.includes('Radial')) return radial(count - 1, false);
      return layout.name.includes('Venn') ? venn(count === 3) : compare;
    case 'Matrix': {
      const columns = Math.min(count, layout.name === 'Quadrant Matrix' ? 2 : layout.name === 'Nine-Cell Matrix' ? 3 : 4);
      return grid(columns, Math.ceil(count / columns), 'Cell', count);
    }
    case 'Pyramid': return pyramid(count, layout.name === 'Inverted Pyramid');
    case 'Picture': return pictures(count, layout.name === 'Picture List');
    default: return layout.parts;
  }
}

export function partsForItems(layout: SmartArtLayout, count: number): Part[] {
  const capacity = layout.parts.filter(isItemPart).length;
  if (count <= 0) return [];
  if (count <= capacity) return resizedParts(layout, count);
  // Keep the layout readable and keep every item when moving to a smaller preset.
  const sections = Math.ceil(count / capacity);
  const columns = Math.ceil(Math.sqrt(sections));
  const rows = Math.ceil(sections / columns);
  const scale = Math.min(1 / columns, 1 / rows);
  return Array.from({ length: sections }, (_, section) => {
    const left = section % columns * artWidth / columns + (artWidth / columns - artWidth * scale) / 2;
    const top = Math.floor(section / columns) * artHeight / rows + (artHeight / rows - artHeight * scale) / 2;
    return resizedParts(layout, Math.min(capacity, count - section * capacity)).map(part => ({
      ...part, x: left + scale * part.x, y: top + scale * part.y, w: part.w * scale, h: part.h * scale,
      ...(layout.name === 'Numbered List' && part.decoration && { label: String(Number(part.label) + section * capacity) }),
      ...(part.points && { points: part.points.map(([x, y]): Point => [left + scale * x, top + scale * y]) }),
    }));
  }).flat();
}
