import { createAdvancedPerformanceSystem, createVirtualWaterfallRenderer } from "../../src/experimental.js";

const config = { containerHeight: 60, itemHeight: 20, overscan: 1, threshold: 10 };
const rows = Array.from({ length: 100 }, (_, i) => ({ label: `Row ${i + 1}`, value: 1 }));

function mount() {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const renderer = createVirtualWaterfallRenderer(host, config);
    const viewport = () => host.querySelector<HTMLElement>(".mw-virtual-waterfall")!;
    const bars = () => Array.from(host.querySelectorAll<SVGGElement>("g.bar-group"));
    const rect = (index: number) => bars()[index].querySelector<SVGRectElement>("rect.waterfall-bar")!;
    return { renderer, host, viewport, bars, rect };
}

afterEach(() => document.body.replaceChildren());

test("renders a bounded window with absolute positions and reports the work actually drawn", () => {
    const { renderer, viewport, bars } = mount();
    renderer.render(rows, 45);
    expect(bars()).toHaveLength(6);
    expect(viewport().style.height).toBe("60px");
    expect(viewport().scrollTop).toBe(45);
    expect(viewport().querySelector("svg")?.style.top).toBe("20px");
    expect(bars()[0].getAttribute("aria-posinset")).toBe("2");
    expect(bars()[0].getAttribute("aria-setsize")).toBe("100");
    expect(bars()[0].getAttribute("aria-label")).toMatch(/Row 2.*running total 2/i);
    expect(renderer.performanceMonitor.getMetrics()).toMatchObject({ itemsRendered: 6, totalItems: 100, virtualizationActive: true });
    expect(renderer.performanceMonitor.generateReport()).toContain("6/100");
});

test("native scrolling preserves running totals and uses the same domain without rereading input", () => {
    const { renderer, viewport, bars, rect } = mount();
    const read = jest.fn(() => 1);
    const data = rows.map(r => ({
        label: r.label,
        get value() {
            return read();
        },
    }));
    renderer.render(data, 0);
    const x0 = Number(rect(0).getAttribute("x"));
    const width = Number(rect(0).getAttribute("width"));
    expect(width).toBeGreaterThan(0);
    read.mockClear();
    viewport().scrollTop = 1200;
    viewport().dispatchEvent(new Event("scroll"));
    expect(read).not.toHaveBeenCalled();
    expect(bars()).toHaveLength(5);
    expect(bars()[1].getAttribute("aria-label")).toMatch(/Row 61.*running total 61/i);
    expect(Number(rect(1).getAttribute("x"))).toBeCloseTo(x0 + 60 * width);
    expect(Number(rect(1).getAttribute("width"))).toBeCloseTo(width);
    renderer.scrollTo(Infinity);
    expect(bars().at(-1)?.getAttribute("aria-posinset")).toBe("100");
    expect(viewport().scrollTop).toBe(1940);
});

test("small scrolls within the same window reuse the rendered labels and bars", () => {
    const { renderer, viewport, bars } = mount();
    renderer.render(rows, 401);
    const observer = new MutationObserver(() => {});
    observer.observe(viewport(), { childList: true, subtree: true, attributes: true });
    renderer.scrollTo(405);
    expect(observer.takeRecords()).toHaveLength(0);
    renderer.scrollTo(425);
    expect(bars()[0].getAttribute("aria-posinset")).toBe("21");
    observer.disconnect();
});

test("flat rows, opening balances, summed stacks, subtotals and negative totals share the core chart rules", () => {
    const { renderer, rect, bars } = mount();
    renderer.render([
        { label: "Opening", start: true, stacks: [{ value: 8 }] },
        { label: "Cost", stacks: [{ value: -3 }, { value: -1 }] },
        { label: "Subtotal", subtotal: true },
        { label: "Rent", value: -6, color: "#ff00ab" },
        { label: "Reset", start: true, stacks: [{ value: 1 }] },
    ]);
    expect(bars()).toHaveLength(5);
    const x = (i: number) => Number(rect(i).getAttribute("x"));
    const width = (i: number) => Number(rect(i).getAttribute("width"));
    expect(width(0)).toBeCloseTo(2 * width(1));
    expect(x(2)).toBeCloseTo(x(0));
    expect(x(2) + width(2)).toBeCloseTo(x(1));
    expect(x(3)).toBeLessThan(x(0));
    expect(x(3) + width(3)).toBeCloseTo(x(1));
    expect(rect(3).getAttribute("fill")).toBe("#ff00ab");
    expect(bars()[3].getAttribute("aria-label")).toMatch(/running total -2/);
    expect(bars()[4].getAttribute("aria-label")).toMatch(/running total 1/);
    expect(renderer.performanceMonitor.getMetrics().virtualizationActive).toBe(false);
});

test("config changes, in-place edits, shrinking data and clearing all update a single viewport", () => {
    const { renderer, host, viewport, bars } = mount();
    const data = rows.map(r => ({ ...r }));
    renderer.render(data, 500);
    renderer.virtualScrollManager.updateConfig({ itemHeight: 30, overscan: 0 });
    expect(bars()).toHaveLength(3);
    expect(bars()[0].getAttribute("aria-posinset")).toBe("17");
    data[0].value = 11;
    renderer.render(data, 0);
    expect(host.querySelectorAll("svg")).toHaveLength(1);
    expect(bars()[1].getAttribute("aria-label")).toMatch(/running total 12/);
    renderer.render([{ label: "Only <row>", value: 0 }], 900);
    expect(bars()).toHaveLength(1);
    expect(viewport().scrollTop).toBe(0);
    expect(viewport().textContent).toContain("Only <row>");
    expect(host.querySelector("row")).toBeNull();
    expect(host.innerHTML).not.toMatch(/NaN|Infinity/);
    renderer.render([]);
    expect(bars()).toHaveLength(0);
    expect(renderer.performanceMonitor.getMetrics()).toMatchObject({ itemsRendered: 0, totalItems: 0 });
});

test("destroy disconnects listeners, removes only owned content and is repeatable", () => {
    const { renderer, host, viewport } = mount();
    const other = host.appendChild(document.createElement("p"));
    renderer.render(rows, 0);
    const oldViewport = viewport();
    const getWindow = jest.spyOn(renderer.virtualScrollManager, "getVirtualizedData");
    renderer.destroy();
    renderer.destroy();
    oldViewport.dispatchEvent(new Event("scroll"));
    renderer.virtualScrollManager.updateConfig({ overscan: 0 });
    expect(() => renderer.render(rows)).toThrow(/destroyed/i);
    expect(getWindow).not.toHaveBeenCalled();
    expect(renderer.performanceMonitor.getMetrics()).toMatchObject({ itemsRendered: 0, totalItems: 0 });
    expect(Array.from(host.children)).toEqual([other]);
});

test("resize observes the viewport, rescales the same rows and stops after destruction", () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, "ResizeObserver");
    const observe = jest.fn();
    const disconnect = jest.fn();
    let refresh!: () => void;
    const Observer = jest.fn((callback: () => void) => {
        refresh = callback;
        return { observe, disconnect };
    });
    Object.defineProperty(globalThis, "ResizeObserver", { configurable: true, value: Observer });
    try {
        const { renderer, viewport, rect, bars } = mount();
        expect(observe).toHaveBeenCalledWith(viewport());
        renderer.render(rows, 120);
        const before = Number(rect(1).getAttribute("width"));
        Object.defineProperty(viewport(), "clientWidth", { value: 360 });
        refresh();
        expect(Number(rect(1).getAttribute("width"))).toBeLessThan(before);
        expect(bars()[1].getAttribute("aria-posinset")).toBe("7");
        renderer.destroy();
        expect(disconnect).toHaveBeenCalledTimes(1);
        const getWindow = jest.spyOn(renderer.virtualScrollManager, "getVirtualizedData");
        refresh();
        expect(getWindow).not.toHaveBeenCalled();
    } finally {
        if (original) Object.defineProperty(globalThis, "ResizeObserver", original);
        else Reflect.deleteProperty(globalThis, "ResizeObserver");
    }
});

test("invalid data cannot replace the current window with nonfinite geometry", () => {
    const { renderer, bars } = mount();
    renderer.render(rows);
    expect(() => renderer.render([{ label: "Bad", value: Infinity }])).toThrow(/finite/i);
    expect(() => renderer.render([{ label: "Bad", stacks: [{ value: NaN }] }])).toThrow(/finite/i);
    const huge = { label: "Huge", value: Number.MAX_VALUE };
    expect(() => renderer.render([huge, { ...huge, label: "Overflow" }])).toThrow(RangeError);
    expect(bars()[0].getAttribute("aria-label")).toContain("Row 1");
    renderer.scrollTo(400);
    expect(bars()[1].getAttribute("aria-label")).toMatch(/Row 21.*running total 21/i);
});

test.each([{ itemHeight: 0 }, { containerHeight: NaN }, { overscan: -1 }, { threshold: 1.5 }])(
    "invalid scroll settings fail atomically on creation and updates (%o)",
    bad => {
        const system = createAdvancedPerformanceSystem();
        expect(() => system.createVirtualScrollManager({ ...config, ...bad })).toThrow(RangeError);
        const scroll = system.createVirtualScrollManager(config);
        expect(() => scroll.updateConfig(bad)).toThrow(RangeError);
        expect(scroll.getVisibleRange(0)).toEqual({ start: 0, end: 4 });
    }
);
