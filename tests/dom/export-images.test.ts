import { select } from "d3";
import { createExportSystem } from "../../src/export.js";

const createUrl = jest.fn();
const revokeUrl = jest.fn();

beforeEach(() => {
    createUrl.mockReset().mockReturnValueOnce("blob:result").mockReturnValue("blob:download");
    revokeUrl.mockReset();
    URL.createObjectURL = createUrl;
    URL.revokeObjectURL = revokeUrl;
});

afterEach(() => {
    jest.restoreAllMocks();
    document.body.replaceChildren();
});

function chart() {
    const container = select(document.body).append("div");
    const svg = container.append("svg").attr("width", "100px").attr("height", "50px");
    svg.append("text").text("Revenue & costs");
    return { container, svg: svg.node()! };
}

// jsdom has a real SVG DOM but no canvas renderer or image decoding.
function canvasMocks() {
    const context = { fillRect: jest.fn(), drawImage: jest.fn() };
    const getContext = jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as any);
    const png = new Blob(["chart"], { type: "image/png" });
    const toBlob = jest.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(done => done(png));
    const load = jest.spyOn(HTMLImageElement.prototype, "src", "set").mockImplementation(function (this: HTMLImageElement) {
        this.dispatchEvent(new Event("load"));
    });
    return { context, getContext, toBlob, png, load };
}

function checkDownload(result: { blob: Blob; url: string; download(): void }, name: string) {
    expect(result.url).toBe("blob:result");
    expect(createUrl).toHaveBeenCalledTimes(1);
    expect(createUrl).toHaveBeenCalledWith(result.blob);
    const click = jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
        expect(this.isConnected).toBe(true);
        expect(this.download).toBe(name);
        expect(this.href).toBe("blob:download");
    });
    result.download();
    expect(click).toHaveBeenCalledTimes(1);
    expect(document.querySelector("a")).toBeNull();
    expect(revokeUrl.mock.calls).toEqual([["blob:download"]]);
}

test("PNG uses the viewBox, scales padding and leaves the source SVG untouched", async () => {
    const { container, svg } = chart();
    Object.defineProperty(svg, "viewBox", { value: { baseVal: { width: 80, height: 40 } } });
    const original = svg.outerHTML;
    const { context, png, load, toBlob } = canvasMocks();
    const result = await createExportSystem().exportPNG(container, { filename: "summary", padding: 4, background: "#def" });
    expect(context).toMatchObject({ fillStyle: "#def", imageSmoothingEnabled: true, imageSmoothingQuality: "high" });
    expect(context.fillRect).toHaveBeenCalledWith(0, 0, 176, 96);
    expect(context.drawImage).toHaveBeenCalledWith(expect.any(Image), 8, 8, 160, 80);
    expect(load).toHaveBeenCalledWith("data:image/svg+xml;charset=utf-8," + encodeURIComponent(result.data));
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), "image/png", 0.95);
    expect(result.data).toContain("Revenue &amp; costs");
    expect(result.data).not.toContain("#def");
    expect(svg.outerHTML).toBe(original);
    expect(result.blob).toBe(png);
    checkDownload(result, "summary.png");
});

test("PNG honors configured quality and scale, with per-call overrides", async () => {
    const { container } = chart();
    const { context, toBlob } = canvasMocks();
    const exporter = createExportSystem().configure({ scale: 3, quality: 0.7, padding: 0, background: "transparent" });
    await exporter.exportPNG(container, { scale: 1, quality: 1 });
    await exporter.exportPNG(container);
    expect(context.fillRect).not.toHaveBeenCalled();
    expect(context.drawImage).toHaveBeenNthCalledWith(1, expect.any(Image), 0, 0, 100, 50);
    expect(context.drawImage).toHaveBeenNthCalledWith(2, expect.any(Image), 0, 0, 300, 150);
    expect(toBlob.mock.calls.map(call => call[2])).toEqual([1, 0.7]);
});

test("raster exports honor the option to omit page styles", async () => {
    const { container } = chart();
    canvasMocks();
    const style = document.body.appendChild(document.createElement("style"));
    style.textContent = "svg text { fill: purple }";
    const exporter = createExportSystem();
    expect((await exporter.exportPNG(container)).data).toContain("purple");
    expect((await exporter.exportPNG(container, { includeStyles: false })).data).not.toContain("purple");
});

test("PDF fits the SVG bounds to the page and creates only the final PDF URL", async () => {
    const { container, svg } = chart();
    svg.removeAttribute("width");
    svg.removeAttribute("height");
    Object.defineProperty(svg, "getBBox", { value: () => ({ width: 80, height: 40 }) });
    const { context, toBlob } = canvasMocks();
    const toDataURL = jest.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/png;base64,AA==");
    const pdf = new Blob(["document"], { type: "application/pdf" });
    const addImage = jest.fn();
    const output = jest.fn(() => pdf);
    const jsPDF = jest.fn(() => ({ internal: { pageSize: { getWidth: () => 200, getHeight: () => 300 } }, addImage, output }));
    const result = await createExportSystem().exportPDF(container, {
        jsPDF,
        filename: "report",
        padding: 0,
        scale: 3,
        orientation: "portrait",
        pageFormat: "letter",
    });
    expect(jsPDF).toHaveBeenCalledWith({ orientation: "portrait", unit: "mm", format: "letter" });
    expect(context.drawImage).toHaveBeenCalledWith(expect.any(Image), 0, 0, 240, 120);
    expect(toDataURL).toHaveBeenCalledWith("image/png");
    expect(addImage).toHaveBeenCalledWith("data:image/png;base64,AA==", "PNG", 10, 105, 180, 90);
    expect(output).toHaveBeenCalledWith("blob");
    expect(result.blob).toBe(pdf);
    expect(toBlob).not.toHaveBeenCalled();
    checkDownload(result, "report.pdf");
});

test("PNG rejects canvas, image and encoding failures before creating a URL", async () => {
    const { container } = chart();
    const { getContext, load, toBlob } = canvasMocks();
    const exporter = createExportSystem();
    getContext.mockReturnValueOnce(null);
    await expect(exporter.exportPNG(container)).rejects.toThrow(/canvas context/);
    load.mockImplementationOnce(function (this: HTMLImageElement) {
        this.dispatchEvent(new Event("error"));
    });
    await expect(exporter.exportPNG(container)).rejects.toThrow(/load SVG image/);
    toBlob.mockImplementationOnce(done => done(null));
    await expect(exporter.exportPNG(container)).rejects.toThrow(/create PNG blob/);
    expect(createUrl).not.toHaveBeenCalled();
});

test("a failed SVG download releases the temporary URL and link and can be retried", () => {
    const { container } = chart();
    const result = createExportSystem().exportSVG(container, { filename: "waterfall" });
    const click = jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementationOnce(() => {
        throw new Error("Download blocked");
    });
    expect(result.download).toThrow("Download blocked");
    expect(document.querySelector("a")).toBeNull();
    expect(revokeUrl.mock.calls).toEqual([["blob:download"]]);
    click.mockImplementation(function (this: HTMLAnchorElement) {
        expect(this.download).toBe("waterfall.svg");
    });
    result.download();
    expect(click).toHaveBeenCalledTimes(2);
    expect(revokeUrl.mock.calls).toEqual([["blob:download"], ["blob:download"]]);
});
