import * as d3 from "d3";
import { createHierarchicalLayout, createHierarchicalLayoutSystem } from "../../src/experimental.js";
import {
    convertToWaterfallFormat,
    createHierarchy,
    createHierarchyFromFlatData,
    extractLayoutData,
    hierarchyLayouts,
} from "../../src/layouts.js";

const system = createHierarchicalLayoutSystem();
const rows = [
    { category: "Ops", label: "Sales", stacks: [{ value: 8 }, { value: 2 }] },
    { category: "Ops", label: "Cost", value: -3 },
    { category: "Other", label: "Rent", value: -2 },
];
const size = { width: 300, height: 120 };
const hierarchy = () => system.transformWaterfallToHierarchy(rows);

describe("updating a rendered hierarchy", () => {
    const mount = () => d3.select(document.body).append("svg");

    afterEach(() => {
        d3.select(document.body).selectAll("*").interrupt().remove();
    });

    test("cluster colors change on existing nodes and links and can revert to defaults", () => {
        const svg = mount();
        const config = { ...size, nodeSize: [20, 50] as [number, number] };
        const layout = system.createClusterLayout(hierarchy(), config);
        system.renderCluster(svg, layout, { ...config, nodeColor: "#112233", linkColor: "#445566" });
        const circle = svg.select(".cluster-node circle").node();
        const link = svg.select(".cluster-link").node();
        system.renderCluster(svg, layout, { ...config, nodeColor: "#669900", linkColor: "#009966" });
        expect(svg.select(".cluster-node circle").node()).toBe(circle);
        expect(svg.select(".cluster-link").node()).toBe(link);
        expect(svg.select(".cluster-node circle").attr("fill")).toBe("#669900");
        expect(svg.select(".cluster-link").attr("stroke")).toBe("#009966");
        system.renderCluster(svg, layout, config);
        expect(svg.select(".cluster-node circle").attr("fill")).toBe("#69b3a2");
        expect(svg.select(".cluster-link").attr("stroke")).toBe("#999");
    });

    test("cluster positioning fits a small SVG but preserves the origin of a caller's group", () => {
        const svg = mount();
        const config = { ...size, nodeSize: [60, 200] as [number, number] };
        const layout = system.createClusterLayout(hierarchy(), config);
        system.renderCluster(svg, layout, config);
        expect(svg.select(".cluster-group").attr("transform")).toMatch(/scale\(0\./);
        const host = mount().append("g").attr("transform", "translate(10,70)");
        system.renderCluster(host, layout, config);
        expect(host.attr("transform")).toBe("translate(10,70)");
        expect(host.select(".cluster-group").attr("transform")).toBeNull();
    });

    test.each(["sunburst", "icicle"] as const)("%s reuses shapes with the latest palette and click handler", type => {
        const svg = mount();
        const config = { ...size, type };
        const layout = system.createPartitionLayout(hierarchy(), config);
        const first = jest.fn();
        const second = jest.fn();
        const draw = (color: string, onNodeClick: () => void) =>
            system.renderPartition(svg, layout, { ...config, colorScale: d3.scaleOrdinal<string, string>([color]), onNodeClick });
        const selector = type === "sunburst" ? ".partition-arc" : ".partition-rect";
        draw("red", first);
        const node = svg.select(selector).node();
        draw("blue", second);
        const shape = svg.select(selector);
        expect(shape.node()).toBe(node);
        expect(shape.attr("fill")).toBe("blue");
        shape.dispatch("click");
        expect(first).not.toHaveBeenCalled();
        expect(second).toHaveBeenCalledTimes(1);
    });

    test("repeated names in different categories and among siblings keep distinct treemap cells", () => {
        const svg = mount();
        const config = { ...size, padding: 0, tile: d3.treemapBinary, round: false };
        const data = [
            { label: "Sales", category: "East", value: 12 },
            { label: "Sales", category: "East", value: 8 },
            { label: "Sales", category: "West", value: 10 },
        ];
        const draw = () => {
            const tree = system.transformWaterfallToHierarchy(data);
            system.renderTreemap(svg, system.createTreemapLayout(tree, config), config);
            return svg.selectAll(".treemap-cell").nodes();
        };
        const first = draw();
        expect(first).toHaveLength(3);
        const second = draw();
        expect(second).toHaveLength(3);
        expect(second.every((cell, i) => cell === first[i])).toBe(true);
        data[2].value = 40;
        expect(draw()[0]).toBe(first[2]);
    });

    test("a treemap cell that returns before its exit finishes stays visible", () => {
        const svg = mount();
        const config = { ...size, padding: 0, tile: d3.treemapBinary, round: false };
        const draw = (count: number) => {
            const data = system.transformWaterfallToHierarchy(rows.slice(0, count));
            system.renderTreemap(svg, system.createTreemapLayout(data, config), config);
        };
        draw(3);
        const cell = d3.select(svg.selectAll(".treemap-cell").nodes()[2]);
        draw(2);
        d3.timerFlush();
        expect(d3.active(cell.node()!)).not.toBeNull();
        draw(3);
        expect(d3.active(cell.node()!)).toBeNull();
        expect(cell.attr("opacity")).toBeNull();
        expect(svg.selectAll(".treemap-cell").size()).toBe(3);
    });

    test("treemap labels, hover and click follow the latest values", () => {
        const svg = mount();
        const config = { ...size, padding: 1, tile: d3.treemapBinary, round: false, onNodeClick: jest.fn(), onNodeHover: jest.fn() };
        const draw = (value: number) => {
            const data = system.transformWaterfallToHierarchy([{ label: "Sales", value }]);
            system.renderTreemap(svg, system.createTreemapLayout(data, config), config);
        };
        draw(1250);
        expect(svg.select(".treemap-value").text()).toBe("1.3K");
        draw(-2_400_000);
        const cell = svg.select(".treemap-cell");
        expect(cell.select(".treemap-value").text()).toBe("2.4M");
        cell.dispatch("mouseenter").dispatch("click");
        expect(config.onNodeHover).toHaveBeenCalledWith(expect.objectContaining({ value: 2_400_000 }));
        expect(config.onNodeClick).toHaveBeenCalledWith(expect.objectContaining({ value: 2_400_000 }));
        expect(cell.select("rect").attr("stroke-width")).toBe("2");
        cell.dispatch("mouseleave");
        expect(cell.select("rect").attr("stroke-width")).toBe("1");
    });

    test("packed nodes expose the current hierarchy to click and hover handlers", () => {
        const svg = mount();
        const config = { ...size, padding: 2, onNodeClick: jest.fn() };
        const layout = system.createPackLayout(hierarchy(), config);
        system.renderPack(svg, layout, config);
        const node = svg.select(".pack-node");
        node.dispatch("mouseenter").dispatch("click");
        expect(config.onNodeClick.mock.calls[0][0]).toBe(layout.children![0]);
        expect(node.select("circle").attr("opacity")).toBe("1");
        node.dispatch("mouseleave");
        expect(node.select("circle").attr("opacity")).toBe("0.7");
    });
});

describe("waterfall hierarchy", () => {
    test("treemap, partition and pack count each leaf magnitude once", () => {
        const data = hierarchy();
        expect(data.value).toBe(15);
        expect(data.children?.map(d => d.value)).toEqual([13, 2]);
        const treemap = system.createTreemapLayout(data, { ...size, tile: d3.treemapBinary, padding: 0, round: false });
        const partition = system.createPartitionLayout(data, { ...size, type: "sunburst" });
        const pack = system.createPackLayout(data, { ...size, padding: 1 });
        for (const root of [treemap, partition, pack]) {
            expect(root.value).toBe(15);
            expect(root.children?.map(child => child.value)).toEqual([13, 2]);
            expect(system.calculateHierarchicalMetrics(root)).toMatchObject({ totalValue: 15, averageValue: 5, leafCount: 3 });
        }
        const area = d3.sum(treemap.leaves(), leaf => (leaf.x1 - leaf.x0) * (leaf.y1 - leaf.y0));
        expect(area).toBeCloseTo(size.width * size.height);
        expect(d3.sum(partition.leaves(), leaf => leaf.x1 - leaf.x0)).toBeCloseTo(2 * Math.PI);
        expect(pack.leaves().every(leaf => leaf.r > 0)).toBe(true);
    });

    test("pack size accessors apply to leaves even if the input has category totals", () => {
        const root = system.createPackLayout(hierarchy(), { ...size, padding: 0, sizeAccessor: d => 2 * (d.value ?? 0) });
        expect(root.value).toBe(30);
    });

    test.each([[], [{ label: "Flat", value: 0 }]].map(data => ({ data })))(
        "zero-weight bubbles have finite centers ($data)",
        ({ data }) => {
            const root = system.createPackLayout(system.transformWaterfallToHierarchy(data), { ...size, padding: 2 });
            for (const node of root.descendants()) {
                expect([node.x, node.y, node.r]).toEqual([size.width / 2, size.height / 2, 0]);
            }
        }
    );

    test("drill-down labels retain their ancestry", () => {
        const data = hierarchy();
        const navigation = system.createDrillDownNavigation(data);
        expect(navigation.find(n => n.name === "Cost")).toMatchObject({ path: ["Root", "Ops", "Cost"], value: 3, hasChildren: false });
        const cluster = system.createClusterLayout(data, { ...size, nodeSize: [20, 50], separation: () => 1 });
        expect(cluster.leaves().map(leaf => leaf.y)).toEqual([100, 100, 100]);
    });

    test("icicle coordinates cover the available width and height", () => {
        const root = system.createPartitionLayout(hierarchy(), { ...size, type: "icicle" });
        expect(d3.max(root.descendants(), node => node.y1)).toBeCloseTo(size.width);
        expect(d3.max(root.descendants(), node => node.x1)).toBeCloseTo(size.height);
    });
});

describe("configurable layouts", () => {
    function freshRoot() {
        return d3.hierarchy(hierarchy()).sum(d => (d.children?.length ? 0 : (d.value ?? 0)));
    }

    test("treemap padding and aspect ratio agree with D3, with side-specific overrides", () => {
        const layout = createHierarchicalLayout().size([300, 120]).padding(5).paddingLeft(7).ratio(2).round(true);
        const expected = d3
            .treemap<ReturnType<typeof hierarchy>>()
            .size([300, 120])
            .padding(5)
            .paddingLeft(7)
            .tile(d3.treemapSquarify.ratio(2))
            .round(true);
        const positions = (node: { x0?: number; x1?: number; y0?: number; y1?: number }) => [node.x0, node.x1, node.y0, node.y1];
        expect(layout(freshRoot()).leaves().map(positions)).toEqual(expected(freshRoot()).leaves().map(positions));
    });

    test("side padding follows the outer setting unless explicitly overridden", () => {
        const layout = createHierarchicalLayout().padding(7);
        expect(layout.paddingInner()).toBe(7);
        expect(layout.paddingOuter()).toBe(7);
        layout.paddingOuter(4).paddingInner(1).paddingTop(8).paddingRight(6).paddingBottom(0);
        expect([layout.paddingTop(), layout.paddingRight(), layout.paddingBottom(), layout.paddingLeft()]).toEqual([8, 6, 0, 4]);
        expect(layout.paddingInner()).toBe(1);
        expect(layout.paddingOuter()).toBe(4);
    });

    test("vertical partitions fit non-square dimensions", () => {
        const layout = createHierarchicalLayout().type("partition").size([300, 120]).partitionOrientation("vertical");
        const nodes = layout(freshRoot()).descendants();
        expect(d3.max(nodes, d => d.x1)).toBeCloseTo(300);
        expect(d3.max(nodes, d => d.y1)).toBeCloseTo(120);
    });

    test.each(["tree", "cluster"] as const)("%s applies node size to each depth", type => {
        const layout = createHierarchicalLayout()
            .type(type)
            .nodeSize([15, 25])
            .separation(() => 1);
        expect(
            layout(freshRoot())
                .leaves()
                .map(node => node.y)
        ).toEqual([50, 50, 50]);
    });

    test("packed circles have positive radii", () => {
        const root = createHierarchicalLayout().type("pack").size([300, 120]).padding(2)(freshRoot());
        expect(root.leaves().every(node => node.r! > 0)).toBe(true);
    });

    test("an all-zero pack has zero radii even with padding", () => {
        const root = d3.hierarchy(hierarchy()).sum(() => 0);
        const packed = createHierarchicalLayout().type("pack").size([300, 120]).padding(3)(root);
        for (const node of packed.descendants()) expect([node.x, node.y, node.r]).toEqual([150, 60, 0]);
    });
});

describe("hierarchy conversion", () => {
    const nested = {
        name: "Overall",
        value: 12,
        children: [
            {
                name: "Retail",
                value: 12,
                children: [
                    { name: "East", value: 5 },
                    { name: "West", value: 7 },
                ],
            },
        ],
    };
    const flat = [
        { id: "east", parent: "root", amount: 5 },
        { id: "root", parent: null, amount: 12 },
        { id: "west", parent: "root", amount: 7 },
    ];
    const byId = (row: (typeof flat)[number]) => row.id;
    const byParent = (row: (typeof flat)[number]) => row.parent;

    test("flat parents can follow their children and a real id of root does not collide with the synthetic root", () => {
        const hierarchy = createHierarchy(flat, {
            idAccessor: byId,
            parentAccessor: byParent,
            valueAccessor: d => d.amount,
            sort: (a, b) => b.value! - a.value!,
        })!;
        expect(hierarchy.value).toBe(12);
        expect(hierarchy.leaves().map(d => d.data.id)).toEqual(["west", "east"]);
        expect(hierarchy.data.id).not.toBe("root");
    });

    test("flat hierarchies reject ambiguous, missing or cyclic parentage", () => {
        const a = { id: "a", parent: null, amount: 2 };
        const b = { id: "b", parent: "a", amount: 3 };
        expect(createHierarchyFromFlatData([a, a], byId, byParent)).toBeNull();
        expect(createHierarchyFromFlatData([b], byId, byParent)).toBeNull();
        expect(createHierarchyFromFlatData([{ ...a, parent: "b" }, b], byId, byParent)).toBeNull();
    });

    test("nested totals count leaves once and honor a custom leaf accessor", () => {
        expect(createHierarchy(nested)!.value).toBe(12);
        expect(createHierarchy(nested, { valueAccessor: d => 2 * d.value })!.value).toBe(24);
    });

    test("depth zero and explicit exclusion of internal nodes are preserved", () => {
        const hierarchy = createHierarchy(nested)!;
        expect(extractLayoutData(hierarchy, { includeRoot: true, includeInternal: true, maxDepth: 0 }).map(n => n.name)).toEqual([
            "Overall",
        ]);
        const rows = convertToWaterfallFormat(hierarchy, { includeRoot: true, maxDepth: 0 });
        expect(rows.map(row => row.label)).toEqual(["Overall"]);
        const leaves = convertToWaterfallFormat(hierarchy, { includeInternal: false, colorScale: "navy" });
        expect(leaves.map(row => row.label)).toEqual(["East", "West"]);
        expect(leaves[0].stacks).toEqual([{ value: 5, label: "5", color: "navy" }]);
    });

    test("anonymous siblings receive distinct ids that point to their actual parent", () => {
        const root = createHierarchy(nested)!;
        const all = extractLayoutData(root, { includeRoot: true, includeInternal: true });
        expect(new Set(all.map(n => n.id)).size).toBe(4);
        expect(extractLayoutData(root).map(n => n.parent)).toEqual([all[1].id, all[1].id]);
    });

    test("direct layout helpers honor zero padding, rounding and orientation", () => {
        const opts = { size: [301, 123] as [number, number], padding: 0, round: true };
        const tree = hierarchyLayouts.treemap(nested, opts);
        expect(tree.leaves()[0]).toMatchObject({ x0: 0, y0: 0 });
        expect(tree.leaves().every(n => Number.isInteger(n.x1))).toBe(true);
        const partition = hierarchyLayouts.partition(nested, { ...opts, orientation: "vertical" });
        expect(d3.max(partition.descendants(), n => n.x1)).toBe(301);
        const packed = hierarchyLayouts.pack(nested, opts);
        expect(packed.r).toBeCloseTo(61.5);
    });
});
