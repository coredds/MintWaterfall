import { waterfallChart } from "../../src/index.js";
import type { ChartConfig } from "../../src/chart/config.js";

test.each(["brushOptions", "tooltipConfig", "exportConfig", "zoomConfig", "margin", "confidenceBands", "milestones"] as const)(
    "%s defaults belong to a single chart",
    key => {
        const a = waterfallChart();
        const b = waterfallChart();
        expect(a[key]()).toEqual(b[key]());
        expect(a[key]()).not.toBe(b[key]());
    }
);

test("plain chart settings are independent, chainable and keep function values intact", () => {
    const chart = waterfallChart();
    const settings = {
        width: 512,
        height: 256,
        margin: { left: 10, right: 15, top: 20, bottom: 25 },
        stacked: true,
        showTotal: true,
        totalLabel: "Last",
        barPadding: 0.1,
        duration: 22,
        ease: t => t * t,
        formatNumber: n => String(n),
        enableBrush: true,
        brushOptions: { handleSize: 9 },
        staggeredAnimations: true,
        staggerDelay: 45,
        scaleType: "time",
        showTrendLine: true,
        trendLineColor: "red",
        trendLineWidth: 8,
        trendLineStyle: "dotted",
        trendLineOpacity: 0.3,
        trendLineType: "moving-average",
        trendLineWindow: 8,
        trendLineDegree: 5,
        enableAccessibility: false,
        tooltipConfig: { className: "detail" },
        enableExport: false,
        exportConfig: { filename: "chart" },
        enableZoom: true,
        zoomConfig: { scaleExtent: [1, 5] },
        responsive: true,
        showValueLabels: false,
        showConnectors: false,
        showGrid: false,
        barRadius: 6,
        tooltipContent: row => row.label,
        valueLabel: row => String(row.barTotal),
        showLegend: true,
        colorMode: "sequential",
    } satisfies Partial<ChartConfig>;
    const keys = Object.keys(settings) as Array<keyof typeof settings>;
    for (const key of keys) {
        expect(Reflect.apply(chart[key], chart, [settings[key]])).toBe(chart);
    }
    for (const key of keys) expect(chart[key]()).toBe(settings[key]);
});
