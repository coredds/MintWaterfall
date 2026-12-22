import { test, expect, openDemo, openFixture } from "./fixtures";

test("the demo loads the virtual waterfall on demand and lets readers jump through 10,000 rows", async ({ page, errors }) => {
    const requests: string[] = [];
    page.on("request", request => {
        if (request.url().endsWith("/dist/mintwaterfall-experimental.min.js")) requests.push(request.url());
    });
    await openDemo(page);
    expect(requests).toHaveLength(0);
    const section = page.locator("#virtual");
    await section.getByRole("button", { name: "Load 10,000 rows" }).click();
    const view = section.getByRole("region", { name: "Waterfall chart" });
    await expect(view).toBeFocused();
    const rows = view.getByRole("listitem");
    await expect(rows.first()).toHaveAttribute("aria-posinset", "1");
    await expect(rows).toHaveCount(12);
    await section.getByRole("button", { name: "Middle" }).click();
    await expect(rows.nth(2)).toHaveAttribute("aria-posinset", "5001");
    await expect(section.locator(".readout")).toContainText("14");
    await section.getByRole("button", { name: "Last" }).click();
    await expect(rows.last()).toHaveAttribute("aria-posinset", "10000");
    await section.getByRole("button", { name: "First" }).click();
    await expect(rows.first()).toHaveAttribute("aria-posinset", "1");
    expect(requests).toHaveLength(1);
    expect(errors).toEqual([]);
});

test("standalone wheel zoom restores D3 defaults and listens only on the active chart", async ({ page, errors }) => {
    await openFixture(page);
    await page.addScriptTag({ url: "/dist/mintwaterfall-experimental.min.js" });
    await page.evaluate(() => {
        const { d3, MintWaterfallExperimental } = window as any;
        const host = d3.select("#chart");
        for (const id of ["first", "second"]) {
            host.append("svg").attr("id", id).attr("width", 280).attr("height", 140).append("g").attr("class", "chart-group");
        }
        (window as any).standaloneZoom = MintWaterfallExperimental.createZoomSystem()
            .configure({ constrain: { x: false, y: true }, wheelDelta: () => 0 })
            .attach(host.select("#first"));
    });
    const first = page.locator("#first");
    const second = page.locator("#second");
    const wheel = { deltaY: -200, clientX: 40, clientY: 60, cancelable: true };
    await first.dispatchEvent("wheel", wheel);
    await expect(first.locator("g")).not.toHaveAttribute("transform");
    await page.evaluate(() => {
        const { d3, standaloneZoom } = window as any;
        standaloneZoom.configure({ wheelDelta: null }).attach(d3.select("#second"));
    });
    await first.dispatchEvent("wheel", wheel);
    await expect(first.locator("g")).not.toHaveAttribute("transform");
    await expect(second.locator("g")).not.toHaveAttribute("transform");
    await second.dispatchEvent("wheel", wheel);
    await expect(second.locator("g")).toHaveAttribute("transform", /^translate\(0,-[\d.]+\) scale\(1\./);
    await page.evaluate(() => (window as any).standaloneZoom.detach());
    const before = await second.locator("g").getAttribute("transform");
    await second.dispatchEvent("wheel", wheel);
    expect(await second.locator("g").getAttribute("transform")).toBe(before);
    expect(errors).toEqual([]);
});

test("dragging near the edge of a bar edits that bar through the hover layer", async ({ page, errors }) => {
    await openFixture(page);
    await page.addScriptTag({ url: "/dist/mintwaterfall-experimental.min.js" });
    await page.evaluate(() => {
        const { d3, MintWaterfallExperimental } = window as any;
        const host = d3.select("#chart").append("svg").attr("width", 200).attr("height", 200);
        const x = d3.scaleBand().domain(["A", "B"]).range([0, 200]);
        const y = d3.scaleLinear().domain([-100, 100]).range([200, 0]);
        const data = [
            { label: "A", value: 60 },
            { label: "B", value: -40 },
        ];
        host.selectAll("rect")
            .data(data)
            .join("rect")
            .attr("class", "bar")
            .attr("width", 100)
            .attr("x", (d: (typeof data)[number]) => x(d.label))
            .attr("y", (d: (typeof data)[number]) => Math.min(y(d.value), y(0)))
            .attr("height", (d: (typeof data)[number]) => Math.abs(d.value))
            .attr("fill", "steelblue")
            .attr("stroke", "navy");
        const controls = MintWaterfallExperimental.createAdvancedInteractionSystem(host, x, y);
        controls.updateData(data);
        controls.setInteractionMode("combined");
        controls.updateDragConstraints({ maxValue: 77, snapToGrid: true, gridSize: 10 });
    });
    const bounds = (await page.locator("#chart svg").boundingBox())!;
    await page.mouse.move(bounds.x + 92, bounds.y + 95);
    await page.mouse.down();
    await page.mouse.move(bounds.x + 180, bounds.y + 10, { steps: 5 });
    await page.mouse.up();
    const bars = page.locator("#chart .bar");
    const heights = await bars.evaluateAll(nodes => nodes.map(n => Math.round(Number(n.getAttribute("height")))));
    expect(heights).toEqual([77, 40]);
    await expect(bars.first()).toHaveAttribute("stroke", "navy");
    expect(errors).toEqual([]);
});

test("a large waterfall scrolls, resizes and cleans up without mounting the full dataset", async ({ page, errors }) => {
    await openFixture(page);
    await page.addScriptTag({ url: "/dist/mintwaterfall-experimental.min.js" });
    await page.evaluate(() => {
        const host = document.querySelector<HTMLElement>("#chart")!;
        host.style.width = "720px";
        const renderer = (window as any).MintWaterfallExperimental.createVirtualWaterfallRenderer(host, {
            itemHeight: 32,
            containerHeight: 192,
            overscan: 2,
            threshold: 100,
        });
        const data = Array.from({ length: 10_000 }, (_, i) => ({ label: `Line ${i + 1}`, value: i % 2 === 0 ? 10 : -10 }));
        renderer.render(data, 0);
        (window as any).virtual = renderer;
    });
    const view = page.locator("#chart .mw-virtual-waterfall");
    const bars = view.locator("g.bar-group");
    await expect(bars).toHaveCount(8);
    expect(await view.evaluate(el => el.scrollHeight)).toBe(320000);
    const oldWidth = (await bars.first().locator("rect").boundingBox())!.width;
    await view.evaluate(el => (el.scrollTop = 160000));
    await expect(bars).toHaveCount(10);
    const middle = bars.nth(2);
    await expect(middle).toHaveAttribute("aria-label", /Line 5001.*running total 10/i);
    expect(Math.abs((await middle.boundingBox())!.y - (await view.boundingBox())!.y)).toBeLessThan(12);
    await page.locator("#chart").evaluate(el => (el.style.width = "380px"));
    await expect.poll(async () => (await middle.locator("rect").boundingBox())!.width).toBeLessThan(oldWidth);
    await view.focus();
    await page.keyboard.press("End");
    await expect(bars.last()).toHaveAttribute("aria-posinset", "10000");
    await expect(bars.last()).toHaveAttribute("aria-label", /running total 0/i);
    await page.evaluate(() => (window as any).virtual.destroy());
    await expect(view).toHaveCount(0);
    expect(errors).toEqual([]);
});

test("hierarchy helpers remove stale shapes when the same SVG receives fewer rows", async ({ page, errors }) => {
    await openFixture(page);
    await page.addScriptTag({ url: "/dist/mintwaterfall-experimental.min.js" });
    const render = (count: number) =>
        page.evaluate(count => {
            const { d3, MintWaterfallExperimental } = window as any;
            const data = [
                { label: "Income", value: 120 },
                { label: "Costs", value: -80 },
                { label: "Reserve", value: 10 },
            ].slice(0, count);
            for (const kind of ["Treemap", "Bubbles", "Sunburst"]) {
                const svg = d3
                    .select("#chart")
                    .selectAll("#" + kind)
                    .data([kind])
                    .join("svg")
                    .attr("id", kind);
                MintWaterfallExperimental["createWaterfall" + kind](data, svg, 480, 260);
            }
        }, count);
    for (const count of [3, 2]) {
        await render(count);
        await expect(page.locator("#Treemap rect")).toHaveCount(count);
        // Bubbles and sunbursts also draw the parent category.
        await expect(page.locator("#Bubbles circle")).toHaveCount(count + 1);
        await expect(page.locator("#Sunburst path")).toHaveCount(count + 1);
        expect(await page.locator("#chart").innerHTML()).not.toMatch(/NaN|Infinity/);
    }
    await expect(page.locator("#Treemap")).not.toContainText("Reserve");
    await expect(page.locator("#Bubbles")).not.toContainText("Reserve");
    expect(errors).toEqual([]);
});

test("an untransformed SVG fits its cluster and redraws existing nodes with new colors", async ({ page, errors }) => {
    await openFixture(page);
    await page.addScriptTag({ url: "/dist/mintwaterfall-experimental.min.js" });
    await page.evaluate(() => {
        const { d3, MintWaterfallExperimental } = window as any;
        const system = MintWaterfallExperimental.createHierarchicalLayoutSystem();
        const rows = [
            { category: "Sales", label: "Income", value: 60 },
            { category: "Expense", label: "Shipping", value: -10 },
            { category: "Sales", label: "Credits", value: 9 },
        ];
        const config = { width: 480, height: 240, nodeSize: [42, 100] };
        const svg = d3.select("#chart").append("svg").attr("width", config.width).attr("height", config.height);
        const tree = system.createClusterLayout(system.transformWaterfallToHierarchy(rows), config);
        system.renderCluster(svg, tree, config);
        system.renderCluster(svg, tree, { ...config, nodeColor: "#669900", linkColor: "#009966" });
    });
    const svg = page.locator("#chart svg");
    await expect(svg.locator(".cluster-node")).toHaveCount(6);
    await expect(svg.locator(".cluster-node circle").first()).toHaveAttribute("fill", "#669900");
    await expect(svg.locator(".cluster-link").first()).toHaveAttribute("stroke", "#009966");
    await page.waitForFunction(() =>
        Array.from(document.querySelectorAll(".cluster-node")).every(
            node => node.hasAttribute("transform") && !(window as any).d3.active(node)
        )
    );
    const clipped = await svg.evaluate(el => {
        const box = el.getBoundingClientRect();
        return Array.from(el.querySelectorAll(".cluster-node"))
            .filter(node => {
                const bounds = node.getBoundingClientRect();
                return bounds.top < box.top || bounds.bottom > box.bottom || bounds.left < box.left || bounds.right > box.right;
            })
            .map(node => node.textContent);
    });
    expect(clipped).toEqual([]);
    expect(errors).toEqual([]);
});

test("sunbursts use the full circle within the requested radius and clear their arcs when switching to icicles", async ({
    page,
    errors,
}) => {
    await openFixture(page);
    await page.addScriptTag({ url: "/dist/mintwaterfall-experimental.min.js" });
    await page.evaluate(() => {
        const { d3, MintWaterfallExperimental } = window as any;
        const svg = d3.select("#chart").append("svg").attr("width", 400).attr("height", 260);
        const system = MintWaterfallExperimental.createHierarchicalLayoutSystem();
        const data = system.transformWaterfallToHierarchy([
            { label: "A", value: 2 },
            { label: "B", value: -3 },
        ]);
        const config = { width: 400, height: 260, innerRadius: 25, outerRadius: 100, type: "sunburst" };
        system.renderPartition(svg, system.createPartitionLayout(data, config), config);
    });
    const group = page.locator(".partition-group");
    await expect(group.locator(".partition-arc").last()).toHaveAttribute("d", /^M/);
    const bounds = await group.evaluate(element => {
        const box = (element as SVGGElement).getBBox();
        return [box.x, box.y, box.width, box.height].map(Math.round);
    });
    expect(bounds).toEqual([-100, -100, 200, 200]);
    expect(await group.locator(".partition-arc").first().getAttribute("d")).toContain("A25,25");

    await page.evaluate(() => {
        const { d3, MintWaterfallExperimental } = window as any;
        const system = MintWaterfallExperimental.createHierarchicalLayoutSystem();
        const data = system.transformWaterfallToHierarchy([{ label: "A", value: 2 }]);
        const config = { width: 400, height: 260, type: "icicle" };
        system.renderPartition(d3.select("#chart svg"), system.createPartitionLayout(data, config), config);
    });
    await expect(group.locator(".partition-arc")).toHaveCount(0);
    await expect(group.locator(".partition-rect")).toHaveCount(3);
    expect(await group.getAttribute("transform")).toBeNull();
    expect(errors).toEqual([]);
});
