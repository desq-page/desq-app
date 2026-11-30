import assert from 'node:assert/strict';
import { test } from 'node:test';
import { init } from 'echarts';
import { reactive } from 'vue';
import { ZipReader, Uint8ArrayReader, TextWriter } from '@zip.js/zip.js';
import { chartWorkbook } from 'shared-vuejs/api/edlib-pptx-export-chart-workbook';
import {
  addChartRow, addChartSeries, chartTypes, compileChart, isCircular,
  readChart, removeChartRow, sampleChart,
} from '../editor-vuejs/src/components/editor/Charts/chartEditor.mjs';

const plot = shape => shape.graphic.graphicData['c:chart'].chartJson['c:chartSpace']['c:chart']['c:plotArea'];

test('every chart type renders and its native caches reopen with the same data', () => {
  for (const [type] of chartTypes) {
    const sample = { ...sampleChart(), type, title: 'Quarterly results' };
    if (isCircular(type)) sample.series.pop();
    const shape = structuredClone(compileChart(reactive(sample)));
    const reopened = readChart(shape);
    assert.equal(reopened?.type, type);
    assert.equal(reopened.title, sample.title);
    assert.deepEqual(reopened.series[0].values, sample.series[0].values);
    assert.ok(shape.chartWorkbookRows.length > 1);
    const chart = init(null, null, { renderer: 'svg', ssr: true, width: 640, height: 380 });
    try {
      chart.setOption(shape.chartData);
      assert.match(chart.renderToSVGString(), /<svg/);
    } finally {
      chart.dispose();
    }
  }
});

test('editing an imported chart updates worksheet values, preserves series formatting and leaves the source intact', async () => {
  const shape = compileChart(sampleChart());
  const source = plot(shape)['c:barChart']['c:ser'][1];
  source['c:spPr']['a:ln'] = { $_w: 9525 };
  const initial = readChart(shape);
  const draft = structuredClone(initial);
  draft.series.shift();
  draft.series[0].sourceIndex = 1;
  draft.series[0].name = 'Edited series';
  draft.series[0].values[0] = '42';
  const edited = compileChart(draft, shape, initial);
  const series = plot(edited)['c:barChart']['c:ser'][0];
  assert.equal(series['c:spPr']['a:ln'].$_w, 9525);
  assert.equal(series['c:tx']['c:strRef']['c:f'], 'Sheet1!$B$1');
  assert.equal(series['c:val']['c:numRef']['c:numCache']['c:pt'][0]['c:v'], '42');
  assert.deepEqual(edited.chartWorkbookRows[1], ['Q1', 42]);
  assert.equal(readChart(shape).series[1].values[0], '3');
  const archive = new ZipReader(new Uint8ArrayReader(await chartWorkbook(edited.chartWorkbookRows)));
  try {
    const sheet = (await archive.getEntries()).find(part => part.filename === 'xl/worksheets/sheet1.xml');
    const xml = await sheet.getData(new TextWriter());
    assert.match(xml, /Edited series/);
    assert.match(xml, /<c r="B2"><v>42<\/v><\/c>/);
  } finally {
    await archive.close();
  }
});

test('row and series operations stay aligned, and invalid values do not compile', () => {
  const sample = sampleChart();
  addChartRow(sample);
  addChartSeries(sample);
  removeChartRow(sample, 0);
  const chart = compileChart(sample);
  assert.equal(chart.chartWorkbookRows.length, 5);
  assert.ok(chart.chartWorkbookRows.every(row => row.length === 4));
  sample.series[0].values[0] = '1,2';
  assert.throws(() => compileChart(sample), /must be numbers/);
  sample.series[0].values[0] = '2';
  sample.type = 'pie';
  assert.throws(() => compileChart(sample), /one series/);
});

test('bubble size caches refer to the correct worksheet columns', () => {
  const sample = { ...sampleChart(), type: 'bubble' };
  const chart = compileChart(sample);
  const series = plot(chart)['c:bubbleChart']['c:ser'];
  assert.equal(series[0]['c:bubbleSize']['c:numRef']['c:f'], 'Sheet1!$C$2:$C$5');
  assert.equal(series[1]['c:bubbleSize']['c:numRef']['c:f'], 'Sheet1!$F$2:$F$5');
  assert.equal(readChart(chart).series[1].sizes[0], '3');
  assert.equal(chart.chartWorkbookRows[1][5], 3);
});

test('linear trendlines render in the preview and remain native to the data series', () => {
  const sample = { ...sampleChart(), type: 'line', trendline: true };
  sample.series[0].values = ['2', '4', '6', '8'];
  const chart = compileChart(sample);
  const [series] = plot(chart)['c:lineChart']['c:ser'];
  assert.equal(series['c:trendline'][0]['c:trendlineType'].$_val, 'linear');
  assert.ok(Object.keys(series).indexOf('c:trendline') < Object.keys(series).indexOf('c:cat'));
  assert.deepEqual(chart.chartData.series[2].data, [2, 4, 6, 8]);
  assert.equal(readChart(chart).trendline, true);
});
