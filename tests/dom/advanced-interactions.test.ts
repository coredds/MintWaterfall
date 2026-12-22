import * as d3 from "d3";
import {
    createAdvancedInteractionSystem,
    createWaterfallDragBehavior,
    createWaterfallForceConfig,
    createWaterfallVoronoiConfig,
} from "../../src/experimental.js";

const margins = { left: 5, right: 5, top: 10, bottom: 10 };

function setup() {
    const svg = d3.select(document.body).append("svg").attr("width", 200).attr("height", 200);
    const x = d3.scaleBand<string>().domain(["A", "B"]).range([0, 200]);
    const y = d3.scaleLinear().domain([-100, 100]).range([200, 0]);
    const controls = createAdvancedInteractionSystem(svg, x, y);
    const data = [
        { label: "A", value: 60 },
        { label: "B", value: -40 },
    ];
    const bars = svg
        .selectAll<SVGRectElement, (typeof data)[number]>("rect")
        .data(data)
        .join("rect")
        .attr("class", "bar")
        .attr("x", d => x(d.label)!)
        .attr("width", x.bandwidth())
        .attr("y", d => Math.min(y(0), y(d.value)))
        .attr("height", d => Math.abs(y(d.value) - y(0)))
        .attr("stroke", "navy")
        .attr("stroke-width", 1)
        .attr("opacity", 0.6);
    controls.updateData(data);
    return { svg, controls, data, bars, x, y };
}

afterEach(() => {
    d3.select(document.body).selectAll("*").interrupt().remove();
});

describe("enhanced hover", () => {
    test("targets cover the full bars, stay inside the configured extent and retain callbacks after updates", () => {
        const { svg, controls } = setup();
        const onCellEnter = jest.fn();
        const onCellLeave = jest.fn();
        const onCellClick = jest.fn();
        controls.enableEnhancedHover({
            ...createWaterfallVoronoiConfig(200, 200, margins),
            showCells: true,
            cellOpacity: 0.25,
            onCellEnter,
            onCellLeave,
            onCellClick,
        });
        const bounds = () =>
            svg
                .selectAll<SVGRectElement, unknown>(".hover-zone")
                .nodes()
                .map(zone => ["x", "y", "width", "height"].map(name => Math.round(Number(zone.getAttribute(name)))));
        expect(bounds()).toEqual([
            [5, 30, 95, 80],
            [100, 90, 95, 60],
        ]);
        const updated = { label: "A", value: 90 };
        controls.updateData([updated]);
        controls.updateHoverExtent([
            [25, 20],
            [80, 140],
        ]);
        expect(bounds()).toEqual([[25, 20, 55, 90]]);
        const zone = svg.select(".hover-zone");
        expect(zone.style("fill-opacity")).toBe("0.25");
        zone.dispatch("mouseenter").dispatch("mouseleave").dispatch("click");
        for (const callback of [onCellEnter, onCellLeave, onCellClick]) {
            expect(callback).toHaveBeenCalledTimes(1);
            expect(callback.mock.calls[0][1]).toBe(updated);
        }
        controls.disableEnhancedHover();
        expect(svg.select(".enhanced-hover-group").empty()).toBe(true);
    });

    test("clearing and refilling data restores enabled hover with its existing configuration", () => {
        const { svg, controls, data } = setup();
        const onCellClick = jest.fn();
        controls.enableEnhancedHover({ ...createWaterfallVoronoiConfig(200, 200, margins), onCellClick });
        controls.updateData([]);
        expect(svg.selectAll(".hover-zone").size()).toBe(0);
        controls.updateData(data);
        svg.select(".hover-zone").dispatch("click");
        expect(onCellClick).toHaveBeenCalledTimes(1);
        controls.disableEnhancedHover();
        controls.updateData(data);
        expect(svg.select(".hover-zone").empty()).toBe(true);
    });

    test("disabling hover restores the bar's original attributes without removing unrelated content", () => {
        const { svg, controls, bars } = setup();
        controls.enableEnhancedHover(createWaterfallVoronoiConfig(200, 200, margins));
        svg.select(".hover-zone").dispatch("mouseenter");
        d3.timerFlush();
        controls.disableEnhancedHover();
        expect(bars.attr("stroke")).toBe("navy");
        expect(bars.attr("stroke-width")).toBe("1");
        expect(bars.attr("opacity")).toBe("0.6");
        expect(d3.active(bars.node()!)).toBeNull();
    });
});

function mouse(target: EventTarget, type: string, x: number, y: number) {
    target.dispatchEvent(new MouseEvent(type, { bubbles: true, view: window, clientX: x, clientY: y }));
}

describe("dragging bars", () => {
    test("horizontal dragging accounts for the original band and preserves the value", () => {
        const { controls, data, bars } = setup();
        controls.enableDrag({ ...createWaterfallDragBehavior(jest.fn()), axis: "horizontal" });
        const [first, second] = bars.nodes();
        mouse(second, "mousedown", 150, 120);
        mouse(first, "mousemove", 80, 35);
        mouse(first, "mouseup", 80, 35);
        expect(second.getAttribute("transform")).toBe("translate(-70, 0)");
        expect(first.getAttribute("transform")).toBeNull();
        expect(data[1].value).toBe(-40);
        expect(Number(second.getAttribute("height"))).toBeCloseTo(40);
        controls.disableDrag();
    });

    test("live constraints take effect, rounding cannot cross a bound, and the original bar keeps the gesture", () => {
        const { controls, data, bars } = setup();
        const onChange = jest.fn();
        controls.enableDrag(createWaterfallDragBehavior(onChange));
        const [first, other] = bars.nodes();
        mouse(first, "mousedown", 50, 40);
        controls.updateDragConstraints({ snapToGrid: true, gridSize: 10, minValue: -23, maxValue: 37 });
        mouse(other, "mousemove", 150, 21);
        const increase = data[0].value;
        mouse(other, "mousemove", 150, 178);
        mouse(other, "mouseup", 150, 178);
        expect(increase).toBe(37);
        expect(data[0].value).toBe(-23);
        expect(onChange).toHaveBeenLastCalledWith(data[0], -23);
        expect(Number(first.getAttribute("height"))).toBeCloseTo(23);
        expect(Number(first.getAttribute("y"))).toBeCloseTo(100);
        expect(first.getAttribute("stroke")).toBe("navy");
        expect(Number(other.getAttribute("height"))).toBeCloseTo(40);
        expect(other.getAttribute("stroke")).toBe("navy");
        controls.disableDrag();
        expect(bars.on("mousedown.drag")).toBeUndefined();
    });

    test("after data changes, combined mode keeps new bars draggable through their hover zones", () => {
        const { controls, svg } = setup();
        controls.setInteractionMode("combined");
        svg.selectAll(".bar").remove();
        const data = [{ label: "A", value: 10 }];
        const bar = svg.append("rect").datum(data[0]).attr("class", "bar").attr("width", 100);
        controls.updateData(data);
        const zone = svg.select<SVGRectElement>(".hover-zone").node()!;
        mouse(zone, "mousedown", 50, 90);
        mouse(zone, "mousemove", 50, 60);
        mouse(zone, "mouseup", 50, 60);
        expect(data[0].value).toBeCloseTo(40);
        expect(Number(bar.attr("height"))).toBeCloseTo(40);
        expect(bar.on("mousedown.drag")).toBeDefined();
        controls.setInteractionMode("none");
        expect(controls.getActiveInteractions()).toEqual([]);
    });
});

describe("force updates", () => {
    test("zero strength is honored and forces can be enabled again on the same simulation", () => {
        const { controls } = setup();
        const simulation = controls.startForceSimulation({
            enabled: true,
            forces: { collision: true },
            strength: { collision: 0, centering: 0, positioning: 0, links: 0 },
        });
        try {
            const collision = simulation.force("collision") as d3.ForceCollide<d3.SimulationNodeDatum>;
            expect(collision.strength()).toBe(0);
            controls.updateForces({ centering: true, positioning: true });
            expect(simulation.force("collision")).toBeUndefined();
            expect(simulation.force("center")).toBeDefined();
            expect(simulation.force("x")).toBeDefined();
            expect(simulation.force("y")).toBeDefined();
            controls.updateForces({ collision: true, links: true });
            expect(simulation.force("center")).toBeUndefined();
            expect(simulation.force("x")).toBeUndefined();
            expect(simulation.force("collision")).toBeDefined();
            expect(simulation.force("link")).toBeDefined();
        } finally {
            controls.stopForceSimulation();
        }
    });

    test("links follow replacement nodes and disappear when there is no pair left", () => {
        const { controls } = setup();
        const simulation = controls.startForceSimulation({ enabled: true, forces: { links: true }, strength: {} });
        const next = [
            { label: "C", value: 1 },
            { label: "D", value: 2 },
            { label: "E", value: 3 },
        ];
        try {
            controls.updateData(next);
            const link = simulation.force("link") as ReturnType<typeof d3.forceLink>;
            expect(link.links()).toHaveLength(2);
            expect(link.links()[0].source).toBe(next[0]);
            expect(link.links()[1].target).toBe(next[2]);
            controls.updateData(next.slice(0, 1));
            expect(simulation.force("link")).toBeUndefined();
            controls.updateData([]);
            expect(controls.getActiveInteractions()).toEqual([]);
        } finally {
            controls.stopForceSimulation();
        }
    });

    test("zero positions survive a tick and completion clears the active state", () => {
        const { controls, bars } = setup();
        const onTick = jest.fn();
        const onEnd = jest.fn();
        const simulation = controls.startForceSimulation({ ...createWaterfallForceConfig(1000), onTick, onEnd }).stop();
        const first = simulation.nodes()[0];
        first.x = first.y = 0;
        simulation.on("tick")!.call(simulation);
        // The original rectangle is centered at (50, 70).
        expect(bars.attr("transform")).toBe("translate(-50, -70)");
        expect(onTick.mock.calls[0][0]).toBe(simulation);
        simulation.on("end")!.call(simulation);
        expect(onEnd.mock.calls[0][0]).toBe(simulation);
        expect(controls.getActiveInteractions()).toEqual([]);
    });

    test("disabling a running simulation stops it and a late tick cannot update the replacement", () => {
        const { controls } = setup();
        const config = createWaterfallForceConfig();
        const onTick = jest.fn();
        const first = controls.startForceSimulation({ ...config, onTick });
        const stop = jest.spyOn(first, "stop");
        const lateTick = first.on("tick")!;
        const disabled = controls.startForceSimulation({ ...config, enabled: false });
        try {
            expect(stop).toHaveBeenCalledTimes(1);
            expect(controls.getActiveInteractions()).toEqual([]);
            controls.startForceSimulation(config);
            lateTick.call(first);
            expect(onTick).not.toHaveBeenCalled();
        } finally {
            disabled.stop();
            controls.stopForceSimulation();
        }
    });
});
