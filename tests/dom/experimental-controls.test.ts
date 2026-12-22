import * as d3 from "d3";
import { createBrushSystem, createZoomSystem } from "../../src/experimental.js";

afterEach(() => document.body.replaceChildren());

describe("standalone brush", () => {
    test("selection and index queries agree at zero and with reversed bounds", () => {
        const brush = createBrushSystem();
        const data = [{ x: 0, value: 99 }, { x: 1 }, { x: 2 }];
        const scale = d3.scaleLinear().domain([0, 2]).range([0, 100]);
        expect(brush.filterDataByBrush(data, [0, 50], scale)).toEqual(data.slice(0, 2));
        expect(brush.getSelectedIndices(data, [50, 0], scale)).toEqual([0, 1]);
        expect(brush.filterDataByBrush(data, [50, 0], scale)).toEqual(data.slice(0, 2));
        expect(brush.getSelectedIndices(data, [0, 0], scale)).toEqual([0]);
    });

    test("summaries retain zero balances and work for large selections", () => {
        const { createSelectionSummary } = createBrushSystem().selectionUtils;
        expect(createSelectionSummary([{ cumulativeTotal: 0, value: 5 }, { value: 0, y: 10 }, { y: -6 }])).toEqual({
            count: 3,
            sum: -6,
            average: -2,
            min: -6,
            max: 0,
            extent: [-6, 0],
        });
        expect(createSelectionSummary(Array(200_000).fill({ value: 2 }))).toMatchObject({ count: 200_000, sum: 400_000 });
    });

    test.each(["x", "y", "xy"] as const)("the %s brush forwards D3 events to the current handlers", type => {
        const factory = createBrushSystem();
        const brush = factory.createBrush({ type }).extent([
            [0, 0],
            [100, 100],
        ]);
        const group = d3.select(document.body).append("svg").append("g").datum("series");
        const events: string[] = [];
        const handler = (event: d3.D3BrushEvent<string>, datum: string) => events.push(event.type + " " + datum);
        factory.onStart(handler).onMove(handler).onEnd(handler);
        const range: d3.BrushSelection =
            type === "xy"
                ? [
                      [1, 2],
                      [8, 9],
                  ]
                : [1, 8];
        group.call(brush).call(brush.move, range);
        expect(events).toEqual(["start series", "brush series", "end series"]);
        const moved = jest.fn();
        factory.onMove(moved);
        group.call(brush.clear);
        expect(moved).toHaveBeenCalledWith(expect.objectContaining({ type: "brush", selection: null }), "series");
    });
});

// A div viewport uses client dimensions, avoiding jsdom's missing SVG viewBox API.
function viewport() {
    const host = d3.select(document.body).append("div");
    host.append("svg").append("g").attr("class", "chart-group");
    return host;
}

describe("standalone zoom", () => {
    test("a disabled system never removes an existing chart's zoom listeners", () => {
        const host = viewport();
        const existing = createZoomSystem().attach(host);
        const wheel = host.on("wheel.zoom");
        createZoomSystem().disable().attach(host).detach();
        expect(host.on("wheel.zoom")).toBe(wheel);
        existing.detach();
    });

    test("enabling after attachment, live configuration and moving between containers update D3 listeners", () => {
        const first = viewport();
        const second = viewport();
        const zoom = createZoomSystem().disable().attach(first);
        expect(first.on("wheel.zoom")).toBeUndefined();
        zoom.enable();
        expect(first.on("wheel.zoom")).toBeDefined();
        expect(first.on("touchstart.zoom")).toBeDefined();
        zoom.configure({ touchable: false });
        expect(first.on("touchstart.zoom")).toBeUndefined();
        zoom.attach(second);
        expect(first.on("wheel.zoom")).toBeUndefined();
        expect(second.on("wheel.zoom")).toBeDefined();
        zoom.configure({ enabled: false });
        expect(second.on("wheel.zoom")).toBeUndefined();
        zoom.configure({ enabled: true });
        expect(second.on("wheel.zoom")).toBeDefined();
        zoom.detach();
        expect(second.on("wheel.zoom")).toBeUndefined();
    });

    test.each(["x", "y"] as const)("disabled %s translation stays at zero at non-unit scale", axis => {
        const host = viewport();
        const zoom = createZoomSystem()
            .configure({ constrain: { x: axis !== "x", y: axis !== "y" } })
            .attach(host);
        const ended = jest.fn();
        zoom.on("zoomend", ended).transform(host, d3.zoomIdentity.translate(20, 30).scale(3));
        const expected = { x: axis === "x" ? 0 : 20, y: axis === "y" ? 0 : 30, k: 3 };
        expect(zoom.getCurrentTransform()).toMatchObject(expected);
        expect(d3.zoomTransform(host.node()!)).toMatchObject(expected);
        expect(ended).toHaveBeenCalledWith(expect.objectContaining({ transform: expect.objectContaining(expected) }));
        expect(host.select(".chart-group").attr("transform")).toBe(zoom.getCurrentTransform().toString());
    });

    test("fitting reversed or point bounds respects the scale limits, centers the target and resets", () => {
        const host = viewport();
        const zoom = createZoomSystem()
            .setDimensions({ width: 220, height: 120, margin: { left: 10, top: 10, right: 10, bottom: 10 } })
            .configure({ scaleExtent: [1, 4], duration: 0 })
            .attach(host);
        zoom.zoomTo({ x: [120, 20], y: [60, 10] });
        expect(zoom.getCurrentTransform()).toMatchObject({ x: -40, y: -20, k: 2 });
        zoom.zoomTo({ x: [20, 20], y: [10, 10] });
        expect(zoom.getCurrentTransform()).toMatchObject({ x: 20, y: 10, k: 4 });
        zoom.zoomTo({ x: [0, 500], y: [0, 300] });
        expect(zoom.getCurrentTransform().k).toBe(1);
        zoom.reset();
        expect(zoom.getCurrentTransform()).toEqual(d3.zoomIdentity);
        expect(host.select(".chart-group").attr("transform")).toBe(d3.zoomIdentity.toString());
    });

    test("an immediate reset interrupts an animated transform without cancelling other transitions", () => {
        const host = viewport();
        const zoom = createZoomSystem().attach(host);
        const node = host.node()!;
        host.transition("other").duration(1000);
        try {
            zoom.transform(host, d3.zoomIdentity.scale(3), 1000);
            d3.timerFlush();
            expect(d3.active(node, "mintwaterfall-zoom")).not.toBeNull();
            zoom.reset(0);
            expect(d3.active(node, "mintwaterfall-zoom")).toBeNull();
            expect(d3.active(node, "other")).not.toBeNull();
            expect(d3.zoomTransform(node)).toEqual(d3.zoomIdentity);
        } finally {
            zoom.detach();
            host.interrupt("other");
        }
    });

    test("removing a previous listener leaves its replacement active", () => {
        const host = viewport();
        const first = jest.fn();
        const second = jest.fn();
        const zoom = createZoomSystem().attach(host).on("zoom", first).on("zoom", second);
        zoom.off("zoom", first).reset(0);
        expect(second).toHaveBeenCalledTimes(1);
        zoom.off("zoom", second).reset(0);
        expect(second).toHaveBeenCalledTimes(1);
    });
});
