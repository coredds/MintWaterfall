# MintWaterfall

[![CI](https://github.com/coredds/MintWaterfall/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/coredds/MintWaterfall/actions/workflows/ci.yml)
[![Security Audit](https://github.com/coredds/MintWaterfall/actions/workflows/security.yml/badge.svg)](https://github.com/coredds/MintWaterfall/actions/workflows/security.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![codecov](https://codecov.io/gh/coredds/MintWaterfall/branch/main/graph/badge.svg)](https://codecov.io/gh/coredds/MintWaterfall)

A TypeScript waterfall chart library built on D3.js v7 — subtotals, stacked segments, themes, tooltips, keyboard navigation, brushing, zooming and export, plus standalone data-processing and statistics helpers.

**[Live demo](https://coredds.github.io/MintWaterfall/)** · **[API reference](https://coredds.github.io/MintWaterfall/api/)**

![A profit-and-loss waterfall chart: revenue, costs, gross profit and operating income subtotals, ending at net income](.github/assets/chart.png)

## Installation

```bash
npm install mintwaterfall d3
# TypeScript users: npm install -D @types/d3
```

Upgrading from 2.x? [Review the 3.0 migration notes](CHANGELOG.md#upgrading-from-2x) for the new `VarianceAnalysis.pValue` field, chart validation, local dates and prediction intervals.

Use ESM imports on Node.js 18 and later. From CommonJS, use `await import("mintwaterfall")` inside an async function. Both entry points load D3 as an ES module, so synchronous `require()` needs [Node.js support for loading ESM](https://nodejs.org/api/modules.html#loading-ecmascript-modules-using-require). Node enables this by default from 20.19 on the 20.x line, 22.12 on the 22.x line and 23.0 onward.

Script tag (UMD, exposes `window.MintWaterfall`):

```html
<script src="https://cdn.jsdelivr.net/npm/d3@7/dist/d3.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/mintwaterfall/dist/mintwaterfall.min.js"></script>
```

## Quick start

```javascript
import * as d3 from "d3";
import { waterfallChart } from "mintwaterfall";

const data = [
  { label: "Revenue", stacks: [{ value: 5200 }] },
  { label: "Cost of sales", stacks: [{ value: -2100 }] },
  { label: "Gross profit", subtotal: true }, // running total so far
  { label: "Operating costs", stacks: [{ value: -1950 }] },
];

const chart = waterfallChart()
  .width(880)
  .height(380)
  .showTotal(true)
  .totalLabel("Net income")
  .formatNumber(d3.format("$,.0f"))
  .enableTooltips(true)
  .responsive(true)
  .on("barClick", (event, d) => console.log(d.label, d.barTotal));

d3.select("#chart").datum(data).call(chart);
```

Call `selection.call(chart)` again after changing data or settings — the chart updates in place with transitions.
An empty or invalid update clears the affected chart. Render valid data again before exporting it.

## Data format

```ts
interface ChartData {
  label: string; // must be unique within the chart
  stacks?: StackData[]; // segments of this step (summed for the bar's change)
  subtotal?: boolean; // draw the running total from zero; does not change it
  start?: boolean; // opening balance: drawn like a total; resets the running total to its value
}

interface StackData {
  value: number;
  color?: string; // optional — defaults to increase/decrease (or palette when stacked)
  label?: string; // shown inside stacked segments and in tooltips
}
```

Bars receive computed fields that are passed to event handlers: `barTotal` (the change), `cumulativeTotal` (running total after the bar), `prevCumulativeTotal`, `isTotal`, `isSubtotal`, `isStart`.

Use finite segment values and unique bar labels, including the generated `totalLabel` when `showTotal` is enabled. On a time scale, each input label must represent a distinct date or timestamp. The chart reserves a separate position for the generated total, so its label can be ordinary text.

## Chart API

All settings are getter/setters: call with no argument to read, with a value to set (returns the chart for chaining).

| Setting                                                                                                                                          | Default                                        | Description                                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `width`, `height`                                                                                                                                | `800`, `400`                                   | Size in px (also used as the `viewBox`).                                                                                                                                                                                                                                                                                                            |
| `margin`                                                                                                                                         | `{ top: 32, right: 24, bottom: 48, left: 56 }` | Minimum margins; the left/bottom grow to fit tick and axis labels.                                                                                                                                                                                                                                                                                  |
| `responsive`                                                                                                                                     | `false`                                        | Scale the SVG to its container width.                                                                                                                                                                                                                                                                                                               |
| `showTotal` / `totalLabel` / `totalColor`                                                                                                        | `false` / `"Total"` / `#475569`                | Append a grand-total bar.                                                                                                                                                                                                                                                                                                                           |
| `stacked`                                                                                                                                        | `false`                                        | Draw each stack as its own segment.                                                                                                                                                                                                                                                                                                                 |
| `orientation`                                                                                                                                    | `"vertical"`                                   | `"horizontal"` puts categories down the left and values along the bottom (long labels are truncated, full text on hover). Brush, zoom, time scales, confidence bands and milestones are vertical-only and are ignored with a warning.                                                                                                               |
| `barPadding`                                                                                                                                     | `0.24`                                         | Gap between bars (0–0.95).                                                                                                                                                                                                                                                                                                                          |
| `barRadius`                                                                                                                                      | `3`                                            | Corner radius in px.                                                                                                                                                                                                                                                                                                                                |
| `valueLabel`                                                                                                                                     | `null`                                         | `(d, defaultText) => string` to customise value labels; return `""` to hide one.                                                                                                                                                                                                                                                                    |
| `showLegend`                                                                                                                                     | `false`                                        | Legend above the plot: segment labels when stacked, otherwise the bar kinds shown.                                                                                                                                                                                                                                                                  |
| `showValueLabels`                                                                                                                                | `true`                                         | Signed labels (`+1,200`, `−450`) above bars; totals unsigned.                                                                                                                                                                                                                                                                                       |
| `showConnectors`                                                                                                                                 | `true`                                         | Dashed lines linking consecutive bars.                                                                                                                                                                                                                                                                                                              |
| `showGrid`                                                                                                                                       | `true`                                         | Horizontal grid lines (zero line is emphasised when the axis crosses zero).                                                                                                                                                                                                                                                                         |
| `formatNumber`                                                                                                                                   | `d3.format(",.0f")`                            | Formatter for axis, labels, tooltips.                                                                                                                                                                                                                                                                                                               |
| `duration` / `ease` / `staggeredAnimations` / `staggerDelay`                                                                                     | `650` / `easeCubicOut` / `false` / `100`       | Animation. Disabled automatically for `prefers-reduced-motion`.                                                                                                                                                                                                                                                                                     |
| `theme`                                                                                                                                          | `null`                                         | `auto` (follows the reader's light/dark setting and updates live), `default`, `dark`, `corporate`, `accessible`, `colorful`, `financial`, `professional`, `heatmap`. Restyles background, grid, axes, text and bar colors. `null` resets.                                                                                                           |
| `enableAdvancedColors` / `colorMode` / `colorTheme`                                                                                              | `false` / `"conditional"` / `"default"`        | Color bars by `conditional` (sign), `sequential` (palette per bar) or `diverging` scale.                                                                                                                                                                                                                                                            |
| `enableTooltips` / `tooltipConfig`                                                                                                               | `false` / `{}`                                 | Hover tooltip with change, running total and stack breakdown. `tooltipConfig({ theme: "light" })` etc.                                                                                                                                                                                                                                              |
| `tooltipContent`                                                                                                                                 | `null`                                         | `(d, defaultHtml) => html` to extend or replace tooltip content. Output is inserted as HTML: escape user text with the exported `escapeHtml`.                                                                                                                                                                                                       |
| `enableAccessibility`                                                                                                                            | `true`                                         | ARIA roles/labels, focusable bars, keyboard navigation, chart summary.                                                                                                                                                                                                                                                                              |
| `enableBrush`                                                                                                                                    | `false`                                        | Horizontal brush; emits `brushSelection`.                                                                                                                                                                                                                                                                                                           |
| `enableZoom` / `zoomConfig`                                                                                                                      | `false` / `{}`                                 | Horizontal zoom & pan (`{ scaleExtent: [1, 8] }`).                                                                                                                                                                                                                                                                                                  |
| `enableExport` / `exportConfig`                                                                                                                  | `true` / `{}`                                  | Allow `chart.export()`; `exportConfig({ filename })`.                                                                                                                                                                                                                                                                                               |
| `showTrendLine`, `trendLineType`, `trendLineColor`, `trendLineWidth`, `trendLineStyle`, `trendLineOpacity`, `trendLineWindow`, `trendLineDegree` | off                                            | Trend of the running total: `linear`, `polynomial` (least squares), `moving-average`.                                                                                                                                                                                                                                                               |
| `confidenceBands` / `enableConfidenceBands`                                                                                                      | off                                            | Shaded band between optimistic and pessimistic running totals: `confidenceBands({ enabled: true, scenarios: { optimistic, pessimistic }, opacity, showTrendLines })`. Scenario entries are `{ label, value }` changes matched to bars by label; subtotal, total and opening bars behave as in the chart. Partial objects are merged. Vertical only. |
| `milestones` / `enableMilestones` / `addMilestone`                                                                                               | off                                            | Markers at a value above a bar: `addMilestone({ label, value, type: "target" \| "threshold" \| "alert" \| "achievement", description })`. Vertical only.                                                                                                                                                                                            |
| `scaleType`                                                                                                                                      | `"auto"`                                       | `"time"` positions bars on a time scale (labels must parse as dates); otherwise categorical.                                                                                                                                                                                                                                                        |
| `data`                                                                                                                                           | `null`                                         | Data to use when the selection has no bound datum.                                                                                                                                                                                                                                                                                                  |

Methods:

- `chart.on(type, handler)` — events below; supports d3-dispatch namespaces (`"barClick.analytics"`).
- `chart.export(format, options?)` — `"svg" | "png" | "json" | "csv"`; resolves to `{ blob, url, data, download() }`.
- `chart.destroy()` releases the tooltip, chart listeners, resize observer, scheduled zoom work and export state. The SVG remains in place. Call the chart again to reuse it.

With brushing enabled, `chart.brushOptions({ extent: [[75, 40], [375, 205]], handleSize: 12 })` sets the brush bounds and resize handle width in SVG units. By default the brush covers the plot area.

### Events

| Event                         | Arguments                                                       |
| ----------------------------- | --------------------------------------------------------------- |
| `barClick`                    | `(event, datum)` — mouse click, or Enter/Space on a focused bar |
| `barMouseover`, `barMouseout` | `(event, datum)`                                                |
| `barFocus`                    | `(event, datum)`                                                |
| `brushSelection`              | `(event, selectedData[])` — empty array when cleared            |
| `chartUpdate`                 | `(processedData[])` — after every render                        |

### Accessibility

With `enableAccessibility(true)` (default) the SVG gets `role="group"`, `aria-roledescription="waterfall chart"` and a generated summary (bar count, final total, largest increase/decrease) as its accessible name and `<title>`. Bars are a `role="list"` of focusable `listitem`s with labels such as _"Cost of sales: decrease of 2,100, running total 3,100"_. Arrow keys / Home / End move between bars; Enter or Space fires `barClick`. The `accessible` theme uses the Okabe–Ito color-blind-safe palette.

## Standalone modules

These are exported for use alongside (or without) the chart:

| Export                                                                                                                                                              | Purpose                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `createDataProcessor`, `createAdvancedDataProcessor`, `createRevenueWaterfall`, `createTemporalWaterfall`, `createVarianceWaterfall`, `transformTransactionData`, … | Shape raw records into chart data (grouping, rollups, temporal aggregation). |
| `createStatisticalSystem`, `analyzeWaterfallStatistics`                                                                                                             | Summaries, outliers, trend analysis, data quality.                           |
| `themes`, `applyTheme`, `getConditionalColor`, `createSequentialScale`, `createDivergingScale`, …                                                                   | Theme definitions and color helpers.                                         |
| `createTooltipSystem`, `createExportSystem`, `createAccessibilitySystem`, `createShapeGenerators`, `createScaleSystem`, `createAnimationSystem`                     | Lower-level building blocks used by or alongside the chart.                  |

TypeScript types for chart data and the chart API are exported too: `ChartData`, `StackData`, `ProcessedData`, `WaterfallChart`, `ChartEventType`, `ChartExportFormat`.

### Period comparisons and dates

`createComparisonWaterfall(current, previous, category, value)` sums duplicate categories in each period and subtracts the previous totals. Missing categories count as zero. Results follow the current period's category order, followed by categories found only in the previous period.

`createTemporalWaterfall(rows, "date", "amount", "month")` groups rows in chronological order. The temporal helpers and time axis treat `YYYY-MM-DD` as a local calendar date. A `Date`, an epoch timestamp in milliseconds or a string with a UTC offset identifies an instant. Periods use the local calendar. Invalid dates throw in the data helpers and produce an error in the chart.

### Statistical analysis

`assessDataQuality` accepts raw values and records with a `value` field. Completeness, accuracy and validity are fractions from 0 to 1. Consistency ranges from 0 to 100. Empty inputs return zero scores. Numeric summaries, outliers, variance and trends exclude nonfinite observations, which count as invalid in quality checks.

```javascript
import { createStatisticalSystem } from "mintwaterfall";

const stats = createStatisticalSystem();
const summary = stats.calculateSummary([4200, 3800, 5100, 4700]);
const trend = stats.analyzeTrend([
  { x: 1, y: 10 },
  { x: 2, y: 12 },
  { x: 3, y: 11 },
  { x: 4, y: 13 },
  { x: 5, y: 15 },
]);
const next = trend.forecast[0]; // x = 6, predicted value = 15.5
```

`analyzeTrend` fits a line and projects three steps beyond the largest x value. A step is the observed x range divided by the number of observations minus one. Each forecast's `confidence` contains the lower and upper limits of a [95% prediction interval](https://online.stat.psu.edu/stat501/Lesson03) for a new observation. These intervals assume a linear trend with independent, normally distributed errors of constant variance. The top-level `confidence` is the nominal level (95). With fewer than three observations or no variation in x, `forecast` is empty and `confidence` is 0.

`analyzeVariance` reports each observation's share of the total squared deviation. The shares sum to 100% when values vary and are zero for constant data. For [one-way ANOVA](https://www.itl.nist.gov/div898/handbook/prc/section4/prc433.htm), initial ASCII letters define groups (`A1` and `A2` belong to `A`). Labels without this prefix use the entire label. Interpret the test only when the groups are meaningful and observations are independent with approximately normal, equal-variance errors. The `significance` label is `significant` for `pValue < 0.05`, `moderate` from 0.05 to below 0.10, and `not significant` otherwise. Without two groups and a positive within-group variance estimate, `pValue` is `null` and the label is `insufficient data`.

### Experimental (`mintwaterfall/experimental`)

Helpers that aren't used by the chart and have limited test coverage live in a separate entry point. They are **not covered by semver**: breaking changes may land in minor releases.

```javascript
import { createHierarchicalLayout, createAdvancedInteractionSystem } from "mintwaterfall/experimental";
```

| Export                                                                                                                                      | Purpose                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `createHierarchicalLayout`, `createHierarchicalLayoutSystem`, `createWaterfallTreemap`, `createWaterfallSunburst`, `createWaterfallBubbles` | Treemap, sunburst, pack and other hierarchical layouts.                                       |
| `createAdvancedInteractionSystem`, `createWaterfallDragBehavior`, `createWaterfallVoronoiConfig`, `createWaterfallForceConfig`              | Drag, rectangular hover zones and force simulation.                                           |
| `createPerformanceManager`, `createAdvancedPerformanceSystem`, `createWaterfallSpatialIndex`, `createVirtualWaterfallRenderer`              | Spatial indexing and virtualised rendering.                                                   |
| `createBrushSystem`, `createZoomSystem`                                                                                                     | Standalone brush/zoom building blocks. For a chart, use `enableBrush` / `enableZoom` instead. |

For a script tag, load `dist/mintwaterfall-experimental.min.js` after D3 and use the global `MintWaterfallExperimental`. Upgrading from 1.x? See the [2.0.0 migration notes](CHANGELOG.md#200---2026-10-03).

#### Updating layouts and interactions

For a cluster, call `createHierarchicalLayoutSystem().renderCluster` with an SVG to fit the nodes and labels inside its configured dimensions. Pass a positioned `<g>` to control the origin and spacing yourself. Reuse the container on subsequent draws to update the shapes and palette.

The standalone interaction system works with D3 selections containing `.bar` elements. Bind each bar to a row with a `label` and numeric `value`. After updating your bars, pass the same row objects to `controls.updateData(rows)` so hover and drag can find the corresponding elements.

```javascript
const controls = createAdvancedInteractionSystem(svg, xScale, yScale);
controls.updateData(rows);
controls.setInteractionMode("combined"); // Drag and hover
controls.updateDragConstraints({ minValue: -50, maxValue: 75, snapToGrid: true, gridSize: 5 });
// Call controls.setInteractionMode("none") before removing the chart.
```

#### Virtual waterfalls

Add `<div id="orders"></div>` to the page. The renderer creates a keyboard-scrollable viewport with horizontal bars. To explore 10,000 rows locally, run `npm run demo` from the repository and open the [virtual waterfall](http://localhost:8080/mintwaterfall-example.html#virtual).

```javascript
import { createVirtualWaterfallRenderer } from "mintwaterfall/experimental";

const rows = Array.from({ length: 10_000 }, (_, i) => ({
  label: `Order ${i + 1}`,
  value: [30, -10, 20, -40][i % 4],
}));
const renderer = createVirtualWaterfallRenderer(document.getElementById("orders"), {
  containerHeight: 320,
  itemHeight: 32,
  overscan: 2,
  threshold: 100,
});
renderer.render(rows);
renderer.scrollTo(5_000 * 32); // Jump to row 5,001 in pixels
console.log(renderer.performanceMonitor.getMetrics().itemsRendered); // 14
// Call renderer.destroy() when removing the chart.
```

- Supply `{ label, value, color? }` rows or regular `ChartData`. Each stack group becomes one bar using its sum and first color. A row with `start: true` resets the running balance. A `{ label, subtotal: true }` row shows that balance.
- `render(rows, scrollTop = 0)` recalculates totals and the scale across the full series. Call it after editing the data. Scrolling reuses those calculations. Hover over a bar for its full label and running total.
- Heights are positive pixel values. At or above `threshold`, the SVG holds the visible rows plus up to `overscan` rows on each side. Smaller datasets draw all rows. Both counts must be nonnegative integers. Adjust settings with `renderer.virtualScrollManager.updateConfig({ containerHeight: 480 })`.
- For a custom view, use `createAdvancedPerformanceSystem().createVirtualScrollManager(config)`. Its `getVirtualizedData(rows, scrollTop)` returns the rows, their vertical offset, total height and metrics.

## Development

```bash
git clone https://github.com/coredds/MintWaterfall.git
cd MintWaterfall
npm install

npm test           # Jest: "unit" (mocked D3) + "dom" (real D3 in jsdom) projects, with coverage
npm run lint       # ESLint (TypeScript + JS)
npm run typecheck  # tsc --noEmit
npm run build      # Rollup bundles + type declarations
npm run demo       # build, then serve the demo at http://localhost:8080/mintwaterfall-example.html

npm run test:e2e         # Playwright browser tests + screenshot comparisons (needs a build)
npm run test:e2e:update  # accept intended visual changes (regenerate screenshots)
npm run check:size       # gzip size budgets for the bundles
npm run check:package    # pack, install in a clean project, type-check and load via ESM/CJS
npm run docs:api         # TypeDoc API reference into api-docs/
node scripts/readme-image.mjs  # regenerate the README image (.github/assets/chart.png) after visual changes
```

Build output:

- `dist/mintwaterfall.esm.js` — ES module
- `dist/mintwaterfall.cjs` — CommonJS
- `dist/mintwaterfall.umd.js`, `dist/mintwaterfall.min.js` — UMD for script tags
- `dist/experimental.esm.js`, `dist/experimental.cjs`, `dist/mintwaterfall-experimental.min.js` — `mintwaterfall/experimental`
- `dist/types/` — TypeScript declarations

D3 is a peer dependency and is not bundled.

See [CHANGELOG.md](CHANGELOG.md) for release notes and [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

## License

MIT — see [LICENSE](LICENSE).
