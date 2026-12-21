// MintWaterfall Export System - TypeScript Version
// Provides SVG, PNG, PDF, and data export capabilities with full type safety

import * as d3 from "d3";

// Type definitions for export system
export interface ExportConfig {
    filename: string;
    quality: number;
    scale: number;
    background: string;
    padding: number;
    includeStyles: boolean;
    includeData: boolean;
}

export interface ExportOptions extends Partial<ExportConfig> {
    width?: number;
    height?: number;
}

export interface ExportResult {
    blob: Blob;
    url: string;
    data: string;
    download: () => void;
}

export interface PNGExportOptions extends Partial<ExportConfig> {
    width?: number;
    height?: number;
    canvas?: HTMLCanvasElement;
    context?: CanvasRenderingContext2D;
}

export interface PDFExportOptions extends Partial<ExportConfig> {
    width?: number;
    height?: number;
    orientation?: "portrait" | "landscape";
    pageFormat?: "a4" | "letter" | "legal" | [number, number];
    margin?: number | { top: number; right: number; bottom: number; left: number };
    /**
     * The jsPDF constructor, e.g. `import { jsPDF } from "jspdf"`. When omitted, the global from
     * jsPDF's UMD build (`window.jspdf.jsPDF`) or a legacy `window.jsPDF` is used.
     */
    jsPDF?: new (options: { orientation?: string; unit?: string; format?: unknown }) => any;
}

const FORMULA_START = /^[=+\-@\t\r]/;
const NUMERIC = /^[+-]?(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?$/i;

function resolveJsPDF(option: PDFExportOptions["jsPDF"]): PDFExportOptions["jsPDF"] | undefined {
    if (option) return option;
    if (typeof window === "undefined") return undefined;
    const w = window as any;
    return w.jspdf?.jsPDF ?? w.jsPDF;
}

export interface DataExportOptions extends Partial<ExportConfig> {
    dataFormat?: "json" | "csv" | "tsv";
    includeMetadata?: boolean;
    delimiter?: string;
    /**
     * CSV/TSV: prefix text cells that a spreadsheet would run as a formula (starting with
     * `=`, `+`, `-`, `@`, tab or carriage return) with `'`. Numbers and numeric text such as
     * `"-5"` are left alone. Default `true`.
     */
    escapeFormulas?: boolean;
}

export interface ChartContainer {
    select(selector: string): d3.Selection<any, any, any, any>;
    node(): any;
}

export interface ExportSystem {
    exportSVG(chartContainer: ChartContainer, options?: ExportOptions): ExportResult;
    exportPNG(chartContainer: ChartContainer, options?: PNGExportOptions): Promise<ExportResult>;
    exportPDF(chartContainer: ChartContainer, options?: PDFExportOptions): Promise<ExportResult>;
    exportData(data: any[], options?: DataExportOptions): ExportResult;
    configure(newConfig: Partial<ExportConfig>): ExportSystem;
    downloadFile(content: string | Blob, filename: string, mimeType?: string): void;
}

export type ExportFormat = "svg" | "png" | "pdf" | "json" | "csv";

export function createExportSystem(): ExportSystem {
    let config: ExportConfig = {
        filename: "waterfall-chart",
        quality: 1.0,
        scale: 1,
        background: "#ffffff",
        padding: 20,
        includeStyles: true,
        includeData: true,
    };

    function getSvg(chartContainer: ChartContainer): SVGSVGElement {
        const svg = chartContainer.select("svg").node();
        if (!svg) throw new Error("No SVG element found in chart container");
        return svg as SVGSVGElement;
    }

    function serializeSvg(svg: SVGSVGElement, opts: ExportConfig): string {
        const clone = svg.cloneNode(true) as SVGSVGElement;
        if (opts.includeStyles) addInlineStyles(clone);
        if (opts.background && opts.background !== "transparent") addBackground(clone, opts.background);
        return new XMLSerializer().serializeToString(clone);
    }

    function exportSVG(chartContainer: ChartContainer, options: ExportOptions = {}): ExportResult {
        const opts = { ...config, ...options };
        const data = serializeSvg(getSvg(chartContainer), opts);
        const blob = new Blob([data], { type: "image/svg+xml;charset=utf-8" });
        return {
            blob,
            url: URL.createObjectURL(blob),
            data,
            download: () => downloadBlob(blob, `${opts.filename}.svg`),
        };
    }

    // PNG and PDF share the same canvas. Only the final downloadable file needs an object URL.
    async function renderCanvas(chartContainer: ChartContainer, opts: ExportConfig) {
        const svg = getSvg(chartContainer);
        const viewBox = svg.viewBox?.baseVal;
        const width = viewBox?.width || parseFloat(svg.getAttribute("width") || "") || svg.getBBox().width;
        const height = viewBox?.height || parseFloat(svg.getAttribute("height") || "") || svg.getBBox().height;
        const canvas = document.createElement("canvas");
        canvas.width = Math.round((width + opts.padding * 2) * opts.scale);
        canvas.height = Math.round((height + opts.padding * 2) * opts.scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Failed to get canvas context");
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        if (opts.background && opts.background !== "transparent") {
            ctx.fillStyle = opts.background;
            ctx.fillRect(0, 0, canvas.width, canvas.height);
        }

        const data = serializeSvg(svg, { ...opts, includeStyles: true, background: "transparent" });
        const img = new Image();
        await new Promise<void>((resolve, reject) => {
            img.onload = () => resolve();
            img.onerror = () => reject(new Error("Failed to load SVG image for PNG conversion"));
            img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(data)}`;
        });
        const padding = opts.padding * opts.scale;
        ctx.drawImage(img, padding, padding, width * opts.scale, height * opts.scale);
        return { canvas, data };
    }

    async function exportPNG(chartContainer: ChartContainer, options: PNGExportOptions = {}): Promise<ExportResult> {
        const opts = { ...config, scale: 2, quality: 0.95, ...options };
        const { canvas, data } = await renderCanvas(chartContainer, opts);
        const blob = await new Promise<Blob>((resolve, reject) => {
            canvas.toBlob(result => (result ? resolve(result) : reject(new Error("Failed to create PNG blob"))), "image/png", opts.quality);
        });
        return {
            blob,
            url: URL.createObjectURL(blob),
            data,
            download: () => downloadBlob(blob, `${opts.filename}.png`),
        };
    }

    async function exportPDF(chartContainer: ChartContainer, options: PDFExportOptions = {}): Promise<ExportResult> {
        const opts = { ...config, orientation: "landscape", pageFormat: "a4", ...options, scale: 2 };
        const JsPDF = resolveJsPDF(opts.jsPDF);
        if (!JsPDF) {
            throw new Error(
                'PDF export requires jsPDF: pass it as the `jsPDF` option (import { jsPDF } from "jspdf") or load jsPDF\'s UMD build.'
            );
        }
        const { canvas } = await renderCanvas(chartContainer, opts);
        const pdf = new JsPDF({ orientation: opts.orientation, unit: "mm", format: opts.pageFormat });
        const pageWidth = pdf.internal.pageSize.getWidth();
        const pageHeight = pdf.internal.pageSize.getHeight();
        // Fit the chart within 10 mm margins, preserving its aspect ratio.
        const scale = Math.min((pageWidth - 20) / canvas.width, (pageHeight - 20) / canvas.height);
        const width = canvas.width * scale;
        const height = canvas.height * scale;
        pdf.addImage(canvas.toDataURL("image/png"), "PNG", (pageWidth - width) / 2, (pageHeight - height) / 2, width, height);
        const blob = pdf.output("blob");
        return {
            blob,
            url: URL.createObjectURL(blob),
            data: blob,
            download: () => downloadBlob(blob, `${opts.filename}.pdf`),
        };
    }

    // Export data in various formats
    function exportData(data: any[], options: DataExportOptions = {}): ExportResult {
        const opts: ExportConfig & DataExportOptions = {
            ...config,
            dataFormat: "json",
            includeMetadata: true,
            delimiter: ",",
            ...options,
        };

        try {
            let content: string;
            let mimeType: string;
            let extension: string;

            switch (opts.dataFormat) {
                case "json": {
                    const jsonData = opts.includeMetadata
                        ? {
                              data,
                              metadata: {
                                  exportDate: new Date().toISOString(),
                                  count: data.length,
                              },
                          }
                        : data;
                    content = JSON.stringify(jsonData, null, 2);
                    mimeType = "application/json";
                    extension = "json";
                    break;
                }

                case "csv":
                    content = convertToCSV(data, opts.delimiter || ",", opts.escapeFormulas !== false);
                    mimeType = "text/csv";
                    extension = "csv";
                    break;

                case "tsv":
                    content = convertToCSV(data, "\t", opts.escapeFormulas !== false);
                    mimeType = "text/tab-separated-values";
                    extension = "tsv";
                    break;

                default:
                    throw new Error(`Unsupported data export format: ${opts.dataFormat}`);
            }

            const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });

            return {
                blob,
                url: URL.createObjectURL(blob),
                data: content,
                download: () => downloadBlob(blob, `${opts.filename}.${extension}`),
            };
        } catch (error) {
            console.error("Data export failed:", error);
            throw error;
        }
    }

    // Helper function to add inline styles to SVG
    function addInlineStyles(svgElement: SVGSVGElement): void {
        try {
            const styleSheets = Array.from(document.styleSheets);
            let styles = "";

            styleSheets.forEach(sheet => {
                try {
                    const rules = Array.from(sheet.cssRules || sheet.rules);
                    rules.forEach(rule => {
                        if (rule.type === CSSRule.STYLE_RULE) {
                            const styleRule = rule as CSSStyleRule;
                            if (
                                styleRule.selectorText &&
                                (styleRule.selectorText.includes(".mintwaterfall") ||
                                    styleRule.selectorText.includes("svg") ||
                                    styleRule.selectorText.includes("chart"))
                            ) {
                                styles += styleRule.cssText;
                            }
                        }
                    });
                } catch (e) {
                    // Skip inaccessible stylesheets (CORS)
                    console.warn("Could not access stylesheet:", e);
                }
            });

            if (styles) {
                const styleElement = document.createElementNS("http://www.w3.org/2000/svg", "style");
                styleElement.textContent = styles;
                svgElement.insertBefore(styleElement, svgElement.firstChild);
            }
        } catch (error) {
            console.warn("Failed to add inline styles:", error);
        }
    }

    // Helper function to add background to SVG
    function addBackground(svgElement: SVGSVGElement, backgroundColor: string): void {
        const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
        rect.setAttribute("width", "100%");
        rect.setAttribute("height", "100%");
        rect.setAttribute("fill", backgroundColor);
        svgElement.insertBefore(rect, svgElement.firstChild);
    }

    // Helper function to convert data to CSV
    function convertToCSV(data: any[], delimiter: string = ",", escapeFormulas: boolean = true): string {
        if (!data || data.length === 0) return "";

        // Get headers from first object
        const headers = Object.keys(data[0]);

        // Create CSV content
        const csvContent = [
            headers.join(delimiter),
            ...data.map(row =>
                headers
                    .map(header => {
                        const value = row[header];
                        let stringValue = value != null ? String(value) : "";
                        // CSV injection: text a spreadsheet would evaluate as a formula
                        if (escapeFormulas && typeof value === "string" && FORMULA_START.test(stringValue) && !NUMERIC.test(stringValue)) {
                            stringValue = `'${stringValue}`;
                        }
                        // Escape quotes and wrap in quotes if contains delimiter
                        if (stringValue.includes(delimiter) || stringValue.includes('"') || stringValue.includes("\n")) {
                            return `"${stringValue.replace(/"/g, '""')}"`;
                        }
                        return stringValue;
                    })
                    .join(delimiter)
            ),
        ].join("\n");

        return csvContent;
    }

    // Helper function to download blob
    function downloadBlob(blob: Blob, filename: string): void {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    }

    // Configure export system
    function configure(newConfig: Partial<ExportConfig>): ExportSystem {
        config = { ...config, ...newConfig };
        return exportSystem;
    }

    // Download file utility
    function downloadFile(content: string | Blob, filename: string, mimeType: string = "text/plain"): void {
        const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
        downloadBlob(blob, filename);
    }

    const exportSystem: ExportSystem = {
        exportSVG,
        exportPNG,
        exportPDF,
        exportData,
        configure,
        downloadFile,
    };

    return exportSystem;
}
