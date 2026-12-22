import { test, expect, openDemo, openFixture } from "./fixtures";

test.describe("demo page", () => {
    test("renders every chart without errors", async ({ page, errors }) => {
        await openDemo(page);
        const counts = await page.evaluate(() =>
            ["pl", "stacked", "theme", "trend", "forecast", "interact"].map(
                id => document.querySelectorAll(`#chart-${id} g.bar-group`).length
            )
        );
        expect(counts).toEqual([10, 6, 7, 12, 6, 25]);
        await expect(page.locator("#chart-forecast path.confidence-band")).toHaveCount(1);
        await expect(page.locator("#chart-forecast path.milestone-marker")).toHaveCount(4);
        await expect(page.locator("#kpis .kpi")).toHaveCount(8);
        expect(errors).toEqual([]);
    });

    test("keyboard: arrows move focus, Enter fires barClick", async ({ page }) => {
        await openDemo(page);
        const bars = page.locator("#chart-pl g.bar-group");
        await bars.first().focus();
        await page.keyboard.press("ArrowRight");
        await expect(bars.nth(1)).toBeFocused();
        await page.keyboard.press("End");
        await expect(bars.last()).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(page.locator("#pl-readout")).toContainText("Net income");
    });

    test("tooltip shows on hover and stays inside the viewport", async ({ page }) => {
        await openDemo(page);
        const last = page.locator("#chart-pl g.bar-group").last();
        await last.scrollIntoViewIfNeeded();
        await last.hover();
        const tip = page.locator(".mintwaterfall-tooltip");
        await expect(tip).toContainText("Net income");
        await expect(tip).toHaveCSS("opacity", "1");
        const box = (await tip.boundingBox())!;
        const vw = page.viewportSize()!.width;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(vw);
    });

    test("orientation toggle switches the P&L chart to horizontal bars and back", async ({ page, errors }) => {
        await openDemo(page);
        const first = page.locator("#chart-pl g.bar-group").first();
        await page.getByRole("button", { name: "Horizontal", exact: true }).click();
        await expect(first).toHaveAttribute("transform", /^translate\(0,/);
        await expect(page.locator("#chart-pl .x-axis .tick text").first()).toHaveText("Revenue");
        await page.getByRole("button", { name: "Vertical", exact: true }).click();
        await expect(first).toHaveAttribute("transform", /,0\)$/);
        expect(errors).toEqual([]);
    });

    test("theme switch restyles the chart", async ({ page }) => {
        await openDemo(page);
        await page.getByRole("button", { name: "Dark", exact: true }).click();
        await expect(page.locator("#chart-theme rect.mw-background")).toHaveAttribute("fill", "#0f172a");
        await page.getByRole("button", { name: "Default", exact: true }).click();
        await expect(page.locator("#chart-theme rect.mw-background")).toHaveCount(0);
    });
});

test.describe("brush and zoom", () => {
    async function setup(page: import("@playwright/test").Page) {
        await openDemo(page);
        const svg = page.locator("#chart-interact svg");
        await svg.scrollIntoViewIfNeeded();
        const box = (await svg.boundingBox())!;
        const y = box.y + box.height * 0.15;
        const firstBar = () => page.locator("#chart-interact g.bar-group").first().getAttribute("transform");
        const drag = async (x0: number, x1: number, shift = false) => {
            if (shift) await page.keyboard.down("Shift");
            await page.mouse.move(box.x + box.width * x0, y);
            await page.mouse.down();
            await page.mouse.move(box.x + box.width * x1, y, { steps: 8 });
            await page.mouse.up();
            if (shift) await page.keyboard.up("Shift");
        };
        const wheel = async () => {
            await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
            await page.mouse.wheel(0, -400);
        };
        return { firstBar, drag, wheel };
    }

    test("wheel zooms; plain drag selects without panning", async ({ page }) => {
        const { firstBar, drag, wheel } = await setup(page);
        const initial = await firstBar();
        await wheel();
        await expect.poll(firstBar).not.toBe(initial);
        const zoomed = await firstBar();
        await drag(0.3, 0.5);
        await expect(page.locator("#brush-readout")).toContainText("bars selected");
        expect(await firstBar()).toBe(zoomed);
    });

    test("Shift+drag pans and clears the stale selection", async ({ page }) => {
        const { firstBar, drag, wheel } = await setup(page);
        await wheel();
        await expect.poll(firstBar).not.toBe("translate(0,0)");
        await drag(0.3, 0.5);
        await expect(page.locator("#brush-readout")).toContainText("bars selected");
        const before = await firstBar();
        await drag(0.6, 0.4, true);
        await expect.poll(firstBar).not.toBe(before);
        await expect(page.locator("#brush-readout")).toContainText("Drag across the chart");
    });
});

test.describe("calendar dates west of UTC", () => {
    test.use({ timezoneId: "America/Sao_Paulo" });

    test("date-only values stay in their month and timestamps use the local calendar", async ({ page, errors }) => {
        await openFixture(page);
        const periods = await page.evaluate(() => {
            const { MintWaterfall } = window as any;
            const rows = [
                { date: "2026-03-01", amount: 10 },
                { date: "2026-03-01T00:30:00Z", amount: 20 },
                { date: "2026-03-31", amount: 5 },
            ];
            return MintWaterfall.createTemporalWaterfall(rows, "date", "amount", "month").map(
                (bar: { label: string; stacks: { value: number }[] }) => [bar.label, bar.stacks[0].value]
            );
        });
        expect(periods).toEqual([
            ["2026-02-01", 20],
            ["2026-03-01", 15],
        ]);
        expect(errors).toEqual([]);
    });
});

test.describe("responsive layout", () => {
    test("resizing the container still updates the viewBox after a wheel zoom", async ({ page, errors }) => {
        await openFixture(page);
        await page.evaluate(() => {
            const { MintWaterfall, d3 } = window as any;
            const chart = MintWaterfall.waterfallChart().responsive(true).enableZoom(true).duration(0);
            d3.select("#chart")
                .style("width", "720px")
                .datum([
                    { label: "A", stacks: [{ value: 10 }] },
                    { label: "B", stacks: [{ value: -5 }] },
                ])
                .call(chart);
        });
        const svg = page.locator("#chart svg");
        const bar = svg.locator("g.bar-group").first();
        const before = await bar.getAttribute("transform");
        await expect(svg).toHaveAttribute("viewBox", /^0 0 720 /);
        await svg.hover();
        await page.mouse.wheel(0, -300);
        await expect.poll(() => bar.getAttribute("transform")).not.toBe(before);
        await page.locator("#chart").evaluate(el => (el.style.width = "480px"));
        await expect(svg).toHaveAttribute("viewBox", /^0 0 480 /);
        expect(errors).toEqual([]);
    });

    test("lays out at the container width and re-lays out on resize", async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await openDemo(page);
        const sizes = () =>
            page.evaluate(() => {
                const svg = document.querySelector("#chart-pl svg") as SVGSVGElement;
                return { rendered: Math.round(svg.getBoundingClientRect().width), viewBox: svg.viewBox.baseVal.width };
            });
        const narrow = await sizes();
        expect(narrow.viewBox).toBeLessThan(400);
        expect(Math.abs(narrow.rendered - narrow.viewBox)).toBeLessThanOrEqual(1);
        await page.setViewportSize({ width: 1280, height: 900 });
        await expect.poll(async () => (await sizes()).viewBox).toBeGreaterThan(700);
        // no horizontal page overflow on phones
        await page.setViewportSize({ width: 390, height: 844 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    });
});

test.describe("export", () => {
    test("PNG export renders non-Latin-1 text at 2x with themed padding", async ({ page }) => {
        await openFixture(page);
        const result = await page.evaluate(async () => {
            const { MintWaterfall: MW, d3 } = window as any;
            const f = d3.format(",.0f");
            const chart = MW.waterfallChart()
                .width(600)
                .height(300)
                .theme("dark")
                .formatNumber((n: number) => "€" + f(n));
            d3.select("#chart")
                .datum([
                    { label: "Umsatz €", stacks: [{ value: 500 }] },
                    { label: "Kosten", stacks: [{ value: -200 }] },
                ])
                .call(chart);
            const png = await chart.export("png");
            const img = new Image();
            await new Promise((res, rej) => {
                img.onload = res;
                img.onerror = rej;
                img.src = png.url;
            });
            const c = document.createElement("canvas");
            c.width = img.width;
            c.height = img.height;
            const ctx = c.getContext("2d", { willReadFrequently: true })!;
            ctx.drawImage(img, 0, 0);
            const svg = await chart.export("svg");
            return {
                type: png.blob.type,
                w: img.width,
                h: img.height,
                corner: Array.from(ctx.getImageData(2, 2, 1, 1).data),
                svgHasEuro: svg.data.includes("€"),
            };
        });
        expect(result.type).toBe("image/png");
        expect([result.w, result.h]).toEqual([1280, 680]);
        expect(result.corner.slice(0, 3)).toEqual([15, 23, 42]); // dark theme background, not white
        expect(result.svgHasEuro).toBe(true);
    });

    test("PDF export rejects a failed image insertion and releases intermediate URLs", async ({ page, errors }) => {
        await openFixture(page);
        const result = await page.evaluate(async () => {
            const { MintWaterfall: MW, d3 } = window as any;
            class BrokenPDF {
                internal = { pageSize: { getWidth: () => 297, getHeight: () => 210 } };
                addImage() {
                    throw new Error("Image insertion failed");
                }
            }
            const container = d3.select("#chart");
            container.datum([{ label: "A", stacks: [{ value: 5 }] }]).call(MW.waterfallChart());
            const live = new Set<string>();
            const create = URL.createObjectURL.bind(URL);
            const revoke = URL.revokeObjectURL.bind(URL);
            URL.createObjectURL = blob => {
                const url = create(blob);
                live.add(url);
                return url;
            };
            URL.revokeObjectURL = url => {
                live.delete(url);
                revoke(url);
            };
            const message = await Promise.race([
                MW.createExportSystem()
                    .exportPDF(container, { jsPDF: BrokenPDF })
                    .catch((error: Error) => error.message),
                new Promise(resolve => setTimeout(() => resolve("still waiting"), 3000)),
            ]);
            return { message, outstanding: live.size };
        });
        expect(result.message).toContain("Image insertion failed");
        expect(result.outstanding).toBe(0);
        expect(errors).toEqual([]);
    });

    test("PDF export finds jsPDF's UMD global (window.jspdf.jsPDF) and embeds the PNG", async ({ page }) => {
        await openFixture(page);
        const result = await page.evaluate(async () => {
            const { MintWaterfall: MW, d3 } = window as any;
            const calls: any[] = [];
            // Minimal stand-in with jsPDF 2.x's UMD shape
            class FakeJsPDF {
                internal = { pageSize: { getWidth: () => 297, getHeight: () => 210 } };
                constructor(opts: any) {
                    calls.push(["new", opts]);
                }
                addImage(data: string, type: string, x: number, y: number, w: number, h: number) {
                    calls.push(["addImage", data.slice(0, 22), type, Math.round(w), Math.round(h)]);
                }
                output() {
                    return new Blob(["%PDF"], { type: "application/pdf" });
                }
            }
            (window as any).jspdf = { jsPDF: FakeJsPDF };
            const chart = MW.waterfallChart().width(600).height(300);
            d3.select("#chart")
                .datum([{ label: "A", stacks: [{ value: 5 }] }])
                .call(chart);
            const pdf = await MW.createExportSystem().exportPDF(d3.select("#chart"), { filename: "x" });
            return { type: pdf.blob.type, calls };
        });
        expect(result.type).toBe("application/pdf");
        expect(result.calls[0]).toEqual(["new", { orientation: "landscape", unit: "mm", format: "a4" }]);
        const [, prefix, type, w, h] = result.calls[1];
        expect([prefix, type]).toEqual(["data:image/png;base64,", "PNG"]);
        expect(w).toBeLessThanOrEqual(277); // fits within 10mm margins
        expect(h).toBeLessThanOrEqual(190);
    });
});
