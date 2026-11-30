import { excelColumn } from 'shared-vuejs/api/edlib-pptx-export-chart-workbook';
import { compileNativeChart } from 'shared-vuejs/api/document-compiler-ppt-master-charts';

export const chartTypes = [
  ['column', 'Column'], ['bar', 'Bar'], ['line', 'Line'], ['area', 'Area'],
  ['pie', 'Pie'], ['doughnut', 'Doughnut'], ['scatter', 'Scatter'],
  ['bubble', 'Bubble'], ['radar', 'Radar'],
];
export const chartPalette = ['#4472C4', '#BC5725', '#21806E', '#7652A1', '#A3670D', '#247995'];
export const isCircular = type => type === 'pie' || type === 'doughnut';
export const isXY = type => type === 'scatter' || type === 'bubble';
export const canTrend = type => ['column', 'bar', 'line', 'scatter'].includes(type);
export const canStack = type => ['column', 'bar', 'line', 'area'].includes(type);
const list = value => Array.isArray(value) ? value : value == null ? [] : [value];
const text = value => String(value?.['#text'] ?? value ?? '');
const copy = value => JSON.parse(JSON.stringify(value));

export function sampleChart() {
  return {
    type: 'column', title: '', grouping: 'standard', legend: 'bottom', labels: false,
    markers: true, smooth: false, trendline: false, gridlines: true, xVisible: true, yVisible: true,
    xTitle: '', yTitle: '', min: '', max: '', hole: 60,
    categories: ['Q1', 'Q2', 'Q3', 'Q4'],
    series: [
      { name: 'Series 1', color: chartPalette[0], values: ['4', '6', '5', '8'], x: ['1', '2', '3', '4'], sizes: ['4', '6', '5', '8'] },
      { name: 'Series 2', color: chartPalette[1], values: ['3', '5', '7', '6'], x: ['1', '2', '3', '4'], sizes: ['3', '5', '7', '6'] },
    ],
  };
}

function chartTitle(node) {
  return list(node?.['c:tx']?.['c:rich']?.['a:p']).map(p =>
    list(p?.['a:r']).map(run => text(run['a:t'])).join('')).join('\n');
}

function cacheValues(container) {
  const cache = container?.['c:numRef']?.['c:numCache'] ?? container?.['c:strRef']?.['c:strCache'] ??
    container?.['c:numLit'] ?? container?.['c:strLit'];
  if (!cache) return [];
  const count = Number(cache['c:ptCount']?.$_val ?? list(cache['c:pt']).length);
  if (!Number.isInteger(count) || count < 0 || count > 1000) return [];
  const result = Array(count).fill('');
  list(cache['c:pt']).forEach(point => {
    const index = Number(point.$_idx);
    if (Number.isInteger(index) && index >= 0 && index < result.length) result[index] = text(point['c:v']);
  });
  return result;
}

function nativeParts(shape) {
  const space = shape?.graphic?.graphicData?.['c:chart']?.chartJson?.['c:chartSpace'];
  const chart = space?.['c:chart'];
  const plot = chart?.['c:plotArea'];
  const keys = Object.keys(plot ?? {}).filter(key => /^c:.*Chart$/.test(key));
  if (keys.length !== 1 || Array.isArray(plot[keys[0]])) return null;
  const key = keys[0];
  const data = plot[key];
  const kind = key.slice(2, -5);
  const type = kind === 'bar' && data['c:barDir']?.$_val !== 'bar' ? 'column' : kind;
  return { space, chart, plot, key, data, type };
}

export function readChart(shape) {
  const native = nativeParts(shape);
  if (!native || !chartTypes.some(([type]) => type === native.type)) return null;
  const { chart, plot, data, type } = native;
  const series = list(data['c:ser']);
  if (!series.length || series.length > 100 || (isCircular(type) && series.length !== 1)) return null;
  const categories = cacheValues(series[0]?.['c:cat']);
  if (!isXY(type) && (!categories.length || series.some(s =>
    JSON.stringify(cacheValues(s['c:cat'])) !== JSON.stringify(categories)))) return null;
  const xy = isXY(type);
  const rows = xy ? Math.max(...series.map(s => cacheValues(s['c:yVal']).length)) : categories.length;
  if (!rows) return null;
  const valueAxes = list(plot['c:valAx']);
  const xAxis = xy ? valueAxes[0] : plot['c:catAx'];
  const yAxis = valueAxes[xy ? 1 : 0];
  const legend = chart['c:legend'];
  const aligned = (values, fallback = '') => Array.from({ length: rows }, (_, i) => values[i] ?? fallback);
  const source = sampleChart();
  return {
    ...source, type, title: chartTitle(chart['c:title']) || shape.chartData?.title?.text || '',
    grouping: ['stacked', 'percentStacked'].includes(data['c:grouping']?.$_val) ? data['c:grouping'].$_val : 'standard',
    legend: legend ? ({ t: 'top', b: 'bottom', l: 'left', r: 'right', tr: 'right' }[legend['c:legendPos']?.$_val] ?? 'bottom') : 'none',
    labels: !!data['c:dLbls'] && Number(data['c:dLbls']['c:showVal']?.$_val ?? 1) !== 0,
    markers: type === 'scatter' ? !['line', 'smooth'].includes(data['c:scatterStyle']?.$_val)
      : series.some(s => s['c:marker']?.['c:symbol']?.$_val !== 'none'),
    smooth: ['smooth', 'smoothMarker'].includes(data['c:scatterStyle']?.$_val) ||
      series.some(s => Number(s['c:smooth']?.$_val) === 1),
    trendline: series.some(s => list(s['c:trendline']).some(line => line['c:trendlineType']?.$_val === 'linear')),
    hole: Number(data['c:holeSize']?.$_val ?? 60),
    gridlines: !!yAxis?.['c:majorGridlines'],
    xVisible: Number(xAxis?.['c:delete']?.$_val ?? 0) !== 1,
    yVisible: Number(yAxis?.['c:delete']?.$_val ?? 0) !== 1,
    xTitle: chartTitle(xAxis?.['c:title']), yTitle: chartTitle(yAxis?.['c:title']),
    min: text(yAxis?.['c:scaling']?.['c:min']?.$_val), max: text(yAxis?.['c:scaling']?.['c:max']?.$_val),
    categories: xy ? Array.from({ length: rows }, (_, i) => String(i + 1)) : categories,
    series: series.map((s, i) => {
      const color = s['c:spPr']?.['a:solidFill']?.['a:srgbClr']?.$_val;
      const name = s['c:tx']?.['c:v'] ?? list(s['c:tx']?.['c:strRef']?.['c:strCache']?.['c:pt'])[0]?.['c:v'];
      return {
        name: text(name) || shape.chartData?.series?.[i]?.name || `Series ${i + 1}`,
        color: /^[0-9a-f]{6}$/i.test(color) ? '#' + color : chartPalette[i % chartPalette.length],
        values: aligned(cacheValues(s[xy ? 'c:yVal' : 'c:val'])),
        x: xy ? aligned(cacheValues(s['c:xVal'])) : categories.map((_, j) => String(j + 1)),
        sizes: type === 'bubble' ? aligned(cacheValues(s['c:bubbleSize'])) : Array(rows).fill('5'),
      };
    }),
  };
}

function numeric(value, label) {
  if (!String(value).trim()) return null;
  const normalized = String(value).trim();
  const number = Number(normalized);
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(normalized) ||
      !Number.isFinite(number) || Math.abs(number) > 1e15) throw Error(label);
  return number;
}

function replaceKeys(target, source, keys) {
  for (const key of keys) {
    if (key in source) target[key] = source[key];
    else delete target[key];
  }
}

function preserveFormatting(shape, compiled, draft, original) {
  const previous = nativeParts(shape);
  const next = nativeParts(compiled);
  if (!previous || !original || previous.type !== draft.type) return;
  const space = copy(previous.space);
  const chart = space['c:chart'];
  const plot = chart['c:plotArea'];
  const data = plot[previous.key];
  const oldSeries = list(data['c:ser']);
  const newSeries = list(next.data['c:ser']);
  const changed = key => draft[key] !== original[key];
  // Every new cache references the embedded worksheet. Reuse series styling by
  // original series index even if the user has removed or added other columns.
  data['c:ser'] = newSeries.map((series, index) => {
    const sourceIndex = draft.series[index].sourceIndex;
    const old = oldSeries[sourceIndex];
    if (!old) return series;
    const target = copy(old);
    replaceKeys(target, series, ['c:idx', 'c:order', 'c:tx', 'c:cat', 'c:val', 'c:xVal', 'c:yVal', 'c:bubbleSize']);
    if (draft.series[index].color !== original.series[sourceIndex]?.color) {
      const style = target['c:spPr'] ??= {};
      replaceKeys(style, series['c:spPr'], ['a:solidFill', 'a:gradFill', 'a:pattFill', 'a:noFill']);
      if (series['c:spPr']['a:ln']) {
        const line = style['a:ln'] ??= {};
        replaceKeys(line, series['c:spPr']['a:ln'], ['a:solidFill', 'a:gradFill', 'a:noFill']);
      }
    }
    if (changed('markers')) replaceKeys(target, series, ['c:marker']);
    if (changed('smooth')) replaceKeys(target, series, ['c:smooth']);
    if (changed('trendline') || changed('grouping')) setTrendline(target, !!series['c:trendline']);
    if (draft.categories.length !== original.categories.length)
      delete target['c:dPt'];
    return target;
  });
  if (changed('title')) replaceKeys(chart, next.chart, ['c:title', 'c:autoTitleDeleted']);
  if (changed('legend')) replaceKeys(chart, next.chart, ['c:legend']);
  if (changed('grouping')) replaceKeys(data, next.data, ['c:grouping', 'c:overlap']);
  if (changed('labels')) replaceKeys(data, next.data, ['c:dLbls']);
  if (changed('hole')) replaceKeys(data, next.data, ['c:holeSize']);
  if (changed('markers') || changed('smooth')) replaceKeys(data, next.data, ['c:scatterStyle']);
  const xy = isXY(draft.type);
  const oldValue = list(plot['c:valAx']);
  const newValue = list(next.plot['c:valAx']);
  const x = xy ? oldValue[0] : plot['c:catAx'];
  const y = oldValue[xy ? 1 : 0];
  const nextX = xy ? newValue[0] : next.plot['c:catAx'];
  const nextY = newValue[xy ? 1 : 0];
  if (x && nextX) {
    if (changed('xVisible')) replaceKeys(x, nextX, ['c:delete']);
    if (changed('xTitle')) replaceKeys(x, nextX, ['c:title']);
  }
  if (y && nextY) {
    if (changed('yVisible')) replaceKeys(y, nextY, ['c:delete']);
    if (changed('yTitle')) replaceKeys(y, nextY, ['c:title']);
    if (changed('gridlines')) replaceKeys(y, nextY, ['c:majorGridlines']);
    if (changed('min') || changed('max'))
      replaceKeys(y['c:scaling'] ??= {}, nextY['c:scaling'], ['c:min', 'c:max']);
  }
  compiled.graphic.graphicData['c:chart'].chartJson['c:chartSpace'] = space;
}

function setTrendline(series, enabled) {
  const trendlines = list(series['c:trendline']).filter(line => line['c:trendlineType']?.$_val !== 'linear');
  delete series['c:trendline'];
  if (enabled) trendlines.push({ 'c:trendlineType': { $_val: 'linear' } });
  if (!trendlines.length) return;
  // DrawingML requires trendlines before errors and data references.
  const dataKeys = ['c:errBars', 'c:cat', 'c:val', 'c:xVal', 'c:yVal', 'c:smooth', 'c:shape', 'c:extLst'];
  const tail = Object.fromEntries(Object.entries(series).filter(([key]) => dataKeys.includes(key)));
  for (const key of Object.keys(tail)) delete series[key];
  Object.assign(series, { 'c:trendline': trendlines }, tail);
}

function linearFit(points) {
  const mean = index => points.reduce((sum, point) => sum + point[index], 0) / points.length;
  const meanX = mean(0);
  const meanY = mean(1);
  const variance = points.reduce((sum, [x]) => sum + (x - meanX) ** 2, 0);
  if (!variance) return null;
  const slope = points.reduce((sum, [x, y]) => sum + (x - meanX) * (y - meanY), 0) / variance;
  return x => meanY + slope * (x - meanX);
}

export function compileChart(draft, shape, original) {
  const { type } = draft;
  const categories = [...draft.categories];
  const xy = isXY(type);
  const circular = isCircular(type);
  if (circular && draft.series.length !== 1) throw Error('Pie and doughnut charts require one series.');
  const min = circular ? null : numeric(draft.min, 'The axis minimum must be a number.');
  const max = circular ? null : numeric(draft.max, 'The axis maximum must be a number.');
  if (min !== null && max !== null && min >= max) throw Error('The axis minimum must be below the maximum.');
  const series = draft.series.map(s => {
    const values = s.values.map(v => numeric(v, 'Chart values must be numbers or empty cells.'));
    const result = { name: s.name.trim(), color: s.color, values };
    if (!xy) return result;
    const points = values.flatMap((y, i) => {
      const x = numeric(s.x[i], 'X values must be numeric.');
      const size = type === 'bubble' ? numeric(s.sizes[i], 'Bubble sizes must be numeric.') : undefined;
      if (x === null && y === null) return [];
      if (x === null || y === null) throw Error('Each point needs both an X and a Y value.');
      if (type === 'bubble' && (size === null || size < 0)) throw Error('Each bubble needs a nonnegative size.');
      return [[x, y, size]];
    });
    return { ...result, points };
  });
  const stacked = canStack(type) && draft.grouping !== 'standard';
  const trendline = draft.trendline && !stacked && canTrend(type);
  const config = {
    type, title: draft.title.trim(), categories, series, colors: series.map(s => s.color),
    ...(stacked && { grouping: draft.grouping }),
    ...(['bar', 'column'].includes(type) && { overlap: stacked ? 100 : 0 }),
    legend: draft.legend === 'none' ? false : { position: draft.legend },
    data_labels: draft.labels, hole_size: draft.hole,
    ...(type === 'line' && { marker: draft.markers ? 'circle' : 'none', smooth: draft.smooth }),
    ...(type === 'scatter' && { scatter_style: draft.smooth
      ? draft.markers ? 'smoothMarker' : 'smooth'
      : draft.markers ? 'marker' : 'line' }),
    axes: {
      [xy ? 'x' : 'category']: { title: draft.xTitle, visible: draft.xVisible },
      [xy ? 'y' : 'value']: {
        title: draft.yTitle, visible: draft.yVisible, major_gridlines: draft.gridlines,
        ...(min !== null && { min }), ...(max !== null && { max }),
      },
    },
  };
  const compiled = compileNativeChart(config);
  const native = nativeParts(compiled);
  list(native.data['c:ser']).forEach((item, index) => {
    // The compiler already produces formulas for Y/values. Link series names
    // and bubble sizes to the matching worksheet columns as well.
    const name = item['c:tx']['c:v'];
    if (trendline) setTrendline(item, true);
    const column = excelColumn(index + 1);
    if (type === 'bubble') {
      const sizeCol = excelColumn(index * 3 + 2);
      const cache = item['c:bubbleSize']['c:numLit'];
      item['c:bubbleSize'] = { 'c:numRef': {
        'c:f': `Sheet1!$${sizeCol}$2:$${sizeCol}$${cache['c:ptCount'].$_val + 1}`,
        'c:numCache': cache,
      } };
    }
    // XY headers include the X/Y suffixes and remain independent of the series name.
    if (!xy) item['c:tx'] = { 'c:strRef': {
      'c:f': `Sheet1!$${column}$1`,
      'c:strCache': { 'c:ptCount': { $_val: 1 }, 'c:pt': [{ $_idx: 0, 'c:v': name }] },
    } };
  });
  const option = compiled.chartData;
  const legend = draft.legend;
  const sideLegend = legend === 'left' || legend === 'right';
  option.tooltip = { trigger: circular || xy || type === 'radar' ? 'item' : 'axis' };
  option.legend = { show: legend !== 'none', orient: sideLegend ? 'vertical' : 'horizontal',
    ...(sideLegend ? { [legend]: 0, top: 'middle' } : { [legend === 'top' ? 'top' : 'bottom']: legend === 'top' && config.title ? 30 : 0 }) };
  option.title = config.title ? { text: config.title, left: 'center' } : undefined;
  option.grid = { left: sideLegend && legend === 'left' ? '24%' : 12,
    right: sideLegend && legend === 'right' ? '24%' : 16,
    top: config.title || legend === 'top' ? config.title && legend === 'top' ? 66 : 40 : 20,
    bottom: legend === 'bottom' ? 42 : 16, containLabel: true };
  const horizontal = type === 'bar';
  const percent = stacked && draft.grouping === 'percentStacked';
  if (!circular && type !== 'radar') {
    const categoryAxis = { type: 'category', data: categories, show: draft.xVisible, name: draft.xTitle };
    const valueAxis = { type: 'value', show: draft.yVisible, name: draft.yTitle,
      ...(min !== null && { min }), ...(max !== null && { max }), axisLabel: percent ? { formatter: '{value}%' } : {},
      splitLine: { show: draft.gridlines } };
    option.xAxis = xy ? { type: 'value', show: draft.xVisible, name: draft.xTitle } : horizontal ? valueAxis : categoryAxis;
    option.yAxis = horizontal ? categoryAxis : valueAxis;
  } else if (type === 'radar') {
    delete option.xAxis;
    delete option.yAxis;
    const largest = series.reduce((limit, s) => Math.max(limit, ...s.values), 1);
    option.radar = { indicator: categories.map(name => ({ name, max: max ?? Math.ceil(largest * 1.2), min: min ?? 0 })), radius: '58%' };
    option.series = [{ type: 'radar', data: series.map(s => ({ name: s.name, value: s.values, itemStyle: { color: s.color } })) }];
  }
  const maxBubbleSize = type === 'bubble'
    ? series.reduce((limit, s) => Math.max(limit, ...s.points.map(point => point[2])), 1) : 1;
  option.series.forEach((item, i) => {
    item.label = { show: draft.labels };
    if (!circular && type !== 'radar') item.itemStyle = { color: series[i].color };
    if (type === 'line') Object.assign(item, { showSymbol: draft.markers, smooth: draft.smooth });
    if (type === 'scatter' && (draft.smooth || !draft.markers))
      Object.assign(item, { type: 'line', smooth: draft.smooth, showSymbol: draft.markers });
    if (type === 'bubble')
      item.data = item.data.map(point => ({ value: point, symbolSize: 36 * Math.sqrt(point[2] / maxBubbleSize) }));
    if (percent) item.data = item.data.map((value, row) => {
      const total = series.reduce((sum, s) => sum + Math.abs(s.values[row] ?? 0), 0);
      return value === null ? null : total ? value * 100 / total : 0;
    });
  });
  if (trendline) {
    option.legend.data = series.map(s => s.name);
    series.forEach((s, index) => {
      const points = xy ? s.points : s.values.flatMap((y, i) => y === null ? [] : [[i, y]]);
      if (points.length < 2) return;
      const fit = linearFit(points);
      if (!fit) return;
      const data = xy
        ? [Math.min(...points.map(point => point[0])), Math.max(...points.map(point => point[0]))].map(x => [x, fit(x)])
        : categories.map((category, i) => horizontal ? [fit(i), category] : fit(i));
      option.series.push({
        type: 'line', name: `Trendline ${index + 1}`, data, silent: true, symbol: 'none',
        lineStyle: { color: s.color, type: 'dashed' }, tooltip: { show: false },
      });
    });
  }
  if (circular) option.color = chartPalette;
  if (shape) preserveFormatting(shape, compiled, draft, original);
  return compiled;
}

export function addChartRow(draft) {
  draft.categories.push(`Category ${draft.categories.length + 1}`);
  for (const series of draft.series) {
    series.values.push('0');
    series.x.push(String(draft.categories.length));
    series.sizes.push('5');
  }
}

export function removeChartRow(draft, row) {
  draft.categories.splice(row, 1);
  for (const series of draft.series)
    for (const column of [series.values, series.x, series.sizes]) column.splice(row, 1);
}

export function addChartSeries(draft) {
  const index = draft.series.length;
  draft.series.push({
    name: `Series ${index + 1}`, color: chartPalette[index % chartPalette.length],
    values: draft.categories.map(() => '0'), x: draft.categories.map((_, i) => String(i + 1)),
    sizes: draft.categories.map(() => '5'),
  });
}
