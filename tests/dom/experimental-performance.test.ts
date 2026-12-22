import * as d3 from "d3";
import { createAdvancedPerformanceSystem, createPerformanceManager, createWaterfallSpatialIndex } from "../../src/experimental.js";

const system = createAdvancedPerformanceSystem();

describe("spatial index", () => {
    test("size counts points, radius search includes coincident points, and clear updates the exposed tree", () => {
        const index = system.createSpatialIndex();
        const points = [
            [0, 0],
            [3, 4],
            [3, 4],
            [100, 20],
        ].map(([x, y], i) => ({ x, y, data: i, index: i }));
        points.forEach(point => index.add(point));
        expect(index.size()).toBe(points.length);
        expect(
            index
                .search(0, 0, 5)
                .map(d => d.index)
                .sort()
        ).toEqual([0, 1, 2]);
        expect(index.findNearest(99, 20)).toBe(points[3]);
        index.remove(points[2]);
        expect(index.search(3, 4, 0)).toEqual([points[1]]);
        const tree = index.quadTree;
        index.clear();
        expect(index.size()).toBe(0);
        expect(tree.size()).toBe(0);
        index.add(points[0]);
        expect(index.quadTree.data()).toEqual([points[0]]);
    });

    test("waterfall lookups use the center of a band and the scaled value", () => {
        const data = [
            { label: "A", value: 9 },
            { label: "B", value: 2 },
        ];
        const x = d3.scaleBand().domain(["A", "B"]).range([0, 300]);
        const y = d3.scaleLinear().domain([0, 10]).range([100, 0]);
        const index = createWaterfallSpatialIndex(data, x, y);
        expect(index.size()).toBe(2);
        expect(index.search(225, 80)).toEqual([{ data: data[1], x: 225, y: 80, index: 1 }]);
    });
});

describe("rendering large datasets", () => {
    const data = Array.from({ length: 20 }, (_, n) => n);

    test("overscan includes partial rows and stays inside the data at both scroll limits", () => {
        const scroll = system.createVirtualScrollManager({ containerHeight: 60, itemHeight: 20, overscan: 1, threshold: 10 });
        expect(scroll.getVisibleRange(45)).toEqual({ start: 1, end: 7 });
        expect(scroll.getVirtualizedData(data, 45)).toMatchObject({
            visibleData: [1, 2, 3, 4, 5, 6],
            offsetY: 20,
            totalHeight: 400,
            metrics: { itemsRendered: 6, totalItems: 20, virtualizationActive: true },
        });
        expect(scroll.getVirtualizedData(data, -100).visibleData).toEqual([0, 1, 2, 3]);
        expect(scroll.getVirtualizedData(data, 9999)).toMatchObject({ visibleData: [16, 17, 18, 19], offsetY: 320 });
        scroll.updateConfig({ threshold: 21 });
        expect(scroll.getVirtualizedData(data, 45)).toMatchObject({ visibleData: data, metrics: { virtualizationActive: false } });
        scroll.destroy();
    });

    test("switching rendering modes removes the previous set of elements", () => {
        const manager = createPerformanceManager();
        const container = d3.create("svg");
        Object.defineProperty(container.node(), "clientHeight", { value: 60 });
        const log = jest.spyOn(console, "log").mockImplementation(() => {});
        try {
            manager.optimizeRendering(container, data);
            expect(container.selectAll(".chart-element").size()).toBe(20);
            manager.enableVirtualization({ renderThreshold: 5, bufferSize: 0 }).optimizeRendering(container, data);
            expect(container.selectAll(".chart-element").size()).toBe(0);
            expect(container.selectAll(".virtual-item").size()).toBe(2);
            expect(manager.getMetrics()).toMatchObject({ visibleElements: 2, renderCalls: 2 });
            manager.disableVirtualization().optimizeRendering(container, [1]);
            expect(container.selectAll(".virtual-item").size()).toBe(0);
            expect(manager.resetMetrics().getMetrics().renderCalls).toBe(0);
        } finally {
            log.mockRestore();
        }
    });

    test("rejects an unknown sampling strategy before processing any data", () => {
        expect(() => system.createDataSampler("other" as any)).toThrow("Unknown sampling strategy: other");
    });

    test("sampling respects the budget and leaves the input order untouched", () => {
        expect(system.optimizeDataForRendering(data, 0)).toEqual([]);
        expect(system.optimizeDataForRendering(data, -1)).toEqual([]);
        expect(system.optimizeDataForRendering(data, 5)).toEqual([0, 4, 8, 12, 16]);
        const original = data.slice();
        for (const mode of ["uniform", "random", "importance"] as const) {
            const sample = system.createDataSampler<number>(mode);
            expect(sample(data, 0)).toEqual([]);
            expect(sample(data, -1)).toEqual([]);
            expect(new Set(sample(data, 3)).size).toBe(3);
            expect(data).toEqual(original);
        }
        expect(system.createDataSampler<number>("importance")(data, 2)).toEqual([0, 19]);
    });
});

test("a performance monitor measures from time zero and counts intervals between frames", () => {
    jest.useFakeTimers();
    try {
        const monitor = system.createPerformanceMonitor();
        monitor.startTiming("render");
        monitor.trackFrameRate();
        expect(monitor.getMetrics().frameRate).toBe(0);
        jest.advanceTimersByTime(20);
        monitor.trackFrameRate();
        expect(monitor.endTiming("render")).toBe(20);
        expect(monitor.getMetrics()).toMatchObject({ renderTime: 20, frameRate: 50 });
        expect(monitor.generateReport()).toContain("20.00ms");
    } finally {
        jest.useRealTimers();
    }
});

test("the dashboard owns just one refresh timer and releases it on disable", () => {
    jest.useFakeTimers();
    const manager = createPerformanceManager();
    const host = document.createElement("div");
    try {
        manager.enableDashboard(host).enableDashboard(host);
        expect(host.childElementCount).toBe(1);
        expect(jest.getTimerCount()).toBe(1);
        jest.advanceTimersByTime(500);
        expect(host.textContent).toContain("MintWaterfall Performance");
        manager.disableDashboard();
        expect(jest.getTimerCount()).toBe(0);
        expect(host.childElementCount).toBe(0);
        expect(manager.getDashboard()).toBeNull();
    } finally {
        manager.disableDashboard();
        jest.useRealTimers();
    }
});
