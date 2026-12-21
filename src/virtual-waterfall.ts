import * as d3 from "d3";
import { computeYDomain, isAnchoredBar, truncateLabel, type ChartData, type ProcessedData } from "./chart/config.js";
import { isValidChartData, prepareData } from "./chart/lifecycle.js";

/** A regular chart step or a single change with an optional fill. */
export type VirtualWaterfallDatum = ChartData | { label: string; value: number; color?: string; start?: boolean };

const totalColor = "#475569";

/** The spacer owns the scroll height. The SVG covers only the rows currently drawn. */
export function createVirtualPlot(container: HTMLElement, refresh: () => void) {
    const viewport = d3
        .select(container)
        .append("div")
        .attr("class", "mw-virtual-waterfall")
        .attr("role", "region")
        .attr("aria-label", "Waterfall chart")
        .attr("tabindex", 0)
        .style("overflow", "hidden auto")
        .style("overflow-anchor", "none")
        .style("background", "#fff")
        .node()!;
    const spacer = d3.select(viewport).append("div").style("position", "relative");
    const svg = spacer
        .append("svg")
        .attr("role", "list")
        .attr("width", "100%")
        .style("position", "absolute")
        .style("font-family", "system-ui, sans-serif")
        .style("font-variant-numeric", "tabular-nums");
    const zero = svg.append("line").attr("stroke", "#cbd5e1").attr("y2", "100%");
    const x = d3.scaleLinear();
    const format = d3.format(",.5~g");
    let lastOffset = -1;
    let lastLength = 0;
    let lastWidth = 0;
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(refresh);
    observer?.observe(viewport);
    viewport.addEventListener("scroll", refresh);

    function prepare(input: readonly VirtualWaterfallDatum[]) {
        const data = input.map(d =>
            d && "value" in d ? { label: d.label, start: d.start, stacks: [{ value: d.value, color: d.color }] } : d
        );
        if (!isValidChartData(data)) throw new TypeError("Each row needs a label and finite values");
        const rows = prepareData(data, { showTotal: false, totalLabel: "", totalColor });
        const domain = computeYDomain(rows, false);
        if (!Number.isFinite(domain[1] - domain[0])) throw new RangeError("Waterfall totals must be finite");
        x.domain(domain);
        return rows;
    }

    function size(height: number, totalHeight: number): void {
        // New data or settings can change the bars even if the visible indices stay the same.
        lastOffset = -1;
        viewport.style.height = `${height}px`;
        spacer.style("height", `${totalHeight}px`);
    }

    function draw(data: ProcessedData[], offset: number, height: number, count: number): void {
        const first = Math.round(offset / height);
        const width = viewport.clientWidth || container.clientWidth || 800;
        if (offset === lastOffset && data.length === lastLength && width === lastWidth) return;
        lastOffset = offset;
        lastLength = data.length;
        lastWidth = width;
        const left = Math.min(180, width * 0.3);
        const font = Math.min(13, height * 0.6, width / 25);
        const gap = height * 0.4;
        x.range([left, width - Math.min(104, width * 0.32)]);
        svg.attr("height", data.length * height)
            .style("top", `${offset}px`)
            .style("font-size", `${font}px`);
        zero.attr("x1", x(0)).attr("x2", x(0));

        // Reuse a bounded pool of rows as the visible range moves.
        const bars = svg
            .selectAll<SVGGElement, ProcessedData>("g.bar-group")
            .data(data)
            .join(enter => {
                const g = enter.append("g").attr("class", "bar-group").attr("role", "listitem");
                g.append("title");
                g.append("line").attr("stroke", "#94a3b8").attr("stroke-dasharray", "3 2");
                g.append("rect").attr("class", "waterfall-bar").attr("rx", 2);
                g.append("text").attr("class", "label").attr("x", 6).attr("dominant-baseline", "middle");
                g.append("text").attr("class", "value").attr("text-anchor", "end").attr("dominant-baseline", "middle");
                return g;
            });
        bars.each(function (row, i) {
            const start = x(row.prevCumulativeTotal ?? 0);
            const end = x(row.cumulativeTotal);
            const anchored = isAnchoredBar(row);
            const value = (!anchored && row.barTotal > 0 ? "+" : "") + format(row.barTotal);
            const label = `${row.label}, ${value}, running total ${row.cumulativeTotal}`;
            const g = d3
                .select(this)
                .attr("transform", `translate(0,${i * height})`)
                .attr("aria-label", label)
                .attr("aria-posinset", first + i + 1)
                .attr("aria-setsize", count);
            g.select("title").text(label);
            const link = row.isSubtotal ? end : start;
            g.select("line")
                .attr("display", first + i && !row.isStart ? null : "none")
                .attr("x1", link)
                .attr("x2", link)
                .attr("y1", -gap / 2)
                .attr("y2", gap / 2);
            const fill = anchored ? totalColor : row.barTotal >= 0 ? "#047857" : "#b91c1c";
            g.select("rect")
                .attr("x", Math.min(start, end))
                .attr("width", Math.abs(end - start))
                .attr("y", gap / 2)
                .attr("height", height - gap)
                .attr("fill", row.stacks[0]?.color || fill);
            g.select("text.label")
                .attr("y", height / 2)
                .attr("fill", "#475569")
                .text(truncateLabel(row.label, Math.floor((left - 12) / (font * 0.65))));
            g.select("text.value")
                .attr("x", width - 6)
                .attr("y", height / 2)
                .attr("fill", fill)
                .text(value);
        });
    }

    function destroy(): void {
        viewport.removeEventListener("scroll", refresh);
        observer?.disconnect();
        svg.selectAll("g.bar-group").remove();
        viewport.remove();
    }

    return { viewport, prepare, size, draw, destroy };
}
