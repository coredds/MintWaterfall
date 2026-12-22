// MintWaterfall Performance System - TypeScript Version
// Implements virtualization, incremental updates, and memory optimization with full type safety

import * as d3 from "d3";
import { createVirtualPlot, type VirtualWaterfallDatum } from "./virtual-waterfall.js";

// Type definitions for performance system
export interface PerformanceMetrics {
    renderTime: number;
    dataProcessingTime: number;
    memoryUsage: number;
    visibleElements: number;
    totalElements: number;
    fps: number;
    lastFrameTime: number;
    averageFrameTime: number;
    peakMemoryUsage: number;
    renderCalls: number;
}

export interface VirtualizationConfig {
    enabled: boolean;
    chunkSize: number;
    renderThreshold: number;
    bufferSize: number;
    preloadCount: number;
    recycleNodes: boolean;
}

export interface VirtualViewport {
    start: number;
    end: number;
    visible: number[];
    bufferStart: number;
    bufferEnd: number;
}

export interface PerformanceOptimization {
    debouncing: boolean;
    throttling: boolean;
    batchUpdates: boolean;
    memoryPooling: boolean;
    geometryOptimization: boolean;
    cssOptimization: boolean;
}

export interface MemoryPool {
    elements: Map<string, any[]>;
    maxSize: number;
    currentSize: number;
    hitCount: number;
    missCount: number;
}

export interface RenderBatch {
    operations: RenderOperation[];
    priority: number;
    timestamp: number;
    elementCount: number;
}

export interface RenderOperation {
    type: "create" | "update" | "remove" | "style" | "attribute";
    element: any;
    data: any;
    properties: Record<string, any>;
}

export interface PerformanceProfiler {
    startTime: number;
    endTime: number;
    samples: number[];
    averageTime: number;
    minTime: number;
    maxTime: number;
}

export interface PerformanceManager {
    enableVirtualization(options?: Partial<VirtualizationConfig>): PerformanceManager;
    disableVirtualization(): PerformanceManager;
    optimizeRendering<E extends d3.BaseType>(container: d3.Selection<E, any, any, any>, data: any[]): PerformanceManager;
    profileOperation(name: string, operation: () => any): any;
    getMetrics(): PerformanceMetrics;
    resetMetrics(): PerformanceManager;
    enableMemoryPooling(options?: Partial<MemoryPool>): PerformanceManager;
    createRenderBatch(): RenderBatch;
    flushRenderBatch(batch: RenderBatch): PerformanceManager;
    setUpdateStrategy(strategy: "immediate" | "debounced" | "throttled" | "batched"): PerformanceManager;
    getDashboard(): HTMLElement | null;
    enableDashboard(container?: HTMLElement): PerformanceManager;
    disableDashboard(): PerformanceManager;
    optimizeMemory(): PerformanceManager;
    getRecommendations(): string[];
}

export function createPerformanceManager(): PerformanceManager {
    // Performance metrics tracking
    let performanceMetrics: PerformanceMetrics = {
        renderTime: 0,
        dataProcessingTime: 0,
        memoryUsage: 0,
        visibleElements: 0,
        totalElements: 0,
        fps: 0,
        lastFrameTime: 0,
        averageFrameTime: 0,
        peakMemoryUsage: 0,
        renderCalls: 0,
    };

    // Virtualization configuration
    const virtualizationConfig: VirtualizationConfig = {
        enabled: false,
        chunkSize: 1000,
        renderThreshold: 10000,
        bufferSize: 200,
        preloadCount: 3,
        recycleNodes: true,
    };

    const virtualViewport: VirtualViewport = {
        start: 0,
        end: 100,
        visible: [],
        bufferStart: 0,
        bufferEnd: 100,
    };

    // Performance optimization settings
    const optimizationConfig: PerformanceOptimization = {
        debouncing: true,
        throttling: true,
        batchUpdates: true,
        memoryPooling: true,
        geometryOptimization: true,
        cssOptimization: true,
    };

    // Memory pool for reusing DOM elements
    const memoryPool: MemoryPool = {
        elements: new Map(),
        maxSize: 1000,
        currentSize: 0,
        hitCount: 0,
        missCount: 0,
    };

    // Performance profiling
    const profilers = new Map<string, PerformanceProfiler>();
    let dashboardElement: HTMLElement | null = null;
    let dashboardTimer: ReturnType<typeof setInterval> | undefined;

    // Frame rate tracking
    let frameCount = 0;
    let lastFpsTime = performance.now();

    function enableVirtualization(options: Partial<VirtualizationConfig> = {}): PerformanceManager {
        Object.assign(virtualizationConfig, options);
        virtualizationConfig.enabled = true;

        console.log("MintWaterfall: Virtualization enabled with config:", virtualizationConfig);
        return performanceManager;
    }

    function disableVirtualization(): PerformanceManager {
        virtualizationConfig.enabled = false;
        console.log("MintWaterfall: Virtualization disabled");
        return performanceManager;
    }

    function calculateVisibleRange(scrollTop: number, containerHeight: number, itemHeight: number): [number, number] {
        const start = Math.floor(scrollTop / itemHeight);
        const end = Math.ceil((scrollTop + containerHeight) / itemHeight);

        // Add buffer for smooth scrolling
        const bufferStart = Math.max(0, start - virtualizationConfig.bufferSize);
        const bufferEnd = end + virtualizationConfig.bufferSize;

        return [bufferStart, bufferEnd];
    }

    function optimizeRendering<E extends d3.BaseType>(container: d3.Selection<E, any, any, any>, data: any[]): PerformanceManager {
        const startTime = performance.now();

        performanceMetrics.totalElements = data.length;

        if (virtualizationConfig.enabled && data.length > virtualizationConfig.renderThreshold) {
            container.selectAll(":scope > .chart-element").remove();
            renderVirtualized(container, data);
        } else {
            container.selectAll(":scope > .virtual-item").remove();
            renderDirect(container, data);
        }

        const endTime = performance.now();
        performanceMetrics.renderTime = endTime - startTime;
        performanceMetrics.renderCalls++;

        updateFPS();
        return performanceManager;
    }

    function renderVirtualized<E extends d3.BaseType>(container: d3.Selection<E, any, any, any>, data: any[]): void {
        // Implement virtualization logic
        const containerNode = container.node() as Element;
        if (!containerNode) return;

        const containerHeight = containerNode.clientHeight;
        const scrollTop = (containerNode as HTMLElement).scrollTop || 0;
        const itemHeight = 30; // Estimate or calculate from data

        const [visibleStart, visibleEnd] = calculateVisibleRange(scrollTop, containerHeight, itemHeight);
        const visibleData = data.slice(visibleStart, Math.min(visibleEnd, data.length));

        virtualViewport.start = visibleStart;
        virtualViewport.end = visibleEnd;
        virtualViewport.visible = visibleData.map((_, i) => i + visibleStart);

        performanceMetrics.visibleElements = visibleData.length;

        // Render only visible elements with proper typing
        const elements = container
            .selectAll<SVGGElement, any>(".virtual-item")
            .data(visibleData, (d: any, i: number) => `item-${i + visibleStart}`);

        elements.exit().remove();

        const enter = elements.enter().append<SVGGElement>("g").attr("class", "virtual-item");

        const merged = elements.merge(enter);
        merged.attr("transform", (d: any, i: number) => `translate(0, ${(i + visibleStart) * itemHeight})`);
    }

    function renderDirect<E extends d3.BaseType>(container: d3.Selection<E, any, any, any>, data: any[]): void {
        // Standard rendering for smaller datasets
        performanceMetrics.visibleElements = data.length;

        const elements = container.selectAll<SVGGElement, any>(".chart-element").data(data);

        elements.exit().remove();

        const enter = elements.enter().append<SVGGElement>("g").attr("class", "chart-element");

        elements.merge(enter);
        // Apply transformations and styles here
    }

    function profileOperation(name: string, operation: () => any): any {
        const startTime = performance.now();
        const result = operation();
        const endTime = performance.now();
        const duration = endTime - startTime;

        if (!profilers.has(name)) {
            profilers.set(name, {
                startTime: 0,
                endTime: 0,
                samples: [],
                averageTime: 0,
                minTime: Infinity,
                maxTime: 0,
            });
        }

        const profiler = profilers.get(name)!;
        profiler.samples.push(duration);
        profiler.minTime = Math.min(profiler.minTime, duration);
        profiler.maxTime = Math.max(profiler.maxTime, duration);
        profiler.averageTime = profiler.samples.reduce((a, b) => a + b, 0) / profiler.samples.length;

        // Keep only recent samples for rolling average
        if (profiler.samples.length > 100) {
            profiler.samples.shift();
        }

        return result;
    }

    function getMetrics(): PerformanceMetrics {
        // Update memory usage if available
        if ("memory" in performance) {
            const memInfo = (performance as any).memory;
            performanceMetrics.memoryUsage = memInfo.usedJSHeapSize;
            performanceMetrics.peakMemoryUsage = Math.max(performanceMetrics.peakMemoryUsage, memInfo.usedJSHeapSize);
        }

        return { ...performanceMetrics };
    }

    function resetMetrics(): PerformanceManager {
        performanceMetrics = {
            renderTime: 0,
            dataProcessingTime: 0,
            memoryUsage: 0,
            visibleElements: 0,
            totalElements: 0,
            fps: 0,
            lastFrameTime: 0,
            averageFrameTime: 0,
            peakMemoryUsage: 0,
            renderCalls: 0,
        };

        profilers.clear();
        frameCount = 0;
        lastFpsTime = performance.now();

        return performanceManager;
    }

    function enableMemoryPooling(options: Partial<MemoryPool> = {}): PerformanceManager {
        Object.assign(memoryPool, options);
        optimizationConfig.memoryPooling = true;

        console.log("MintWaterfall: Memory pooling enabled");
        return performanceManager;
    }

    function createRenderBatch(): RenderBatch {
        return {
            operations: [],
            priority: 1,
            timestamp: performance.now(),
            elementCount: 0,
        };
    }

    function flushRenderBatch(batch: RenderBatch): PerformanceManager {
        const startTime = performance.now();

        // Sort operations by priority and type for optimal rendering
        batch.operations.sort((a, b) => {
            const typeOrder = ["remove", "create", "update", "style", "attribute"];
            return typeOrder.indexOf(a.type) - typeOrder.indexOf(b.type);
        });

        // Execute operations in batch
        batch.operations.forEach(operation => {
            executeRenderOperation(operation);
        });

        const endTime = performance.now();
        performanceMetrics.renderTime += endTime - startTime;

        return performanceManager;
    }

    function executeRenderOperation(operation: RenderOperation): void {
        const { type, element, properties } = operation;

        switch (type) {
            case "create":
                // Create new element logic
                break;
            case "update":
                // Update element data logic
                break;
            case "remove":
                // Remove element logic
                if (element && element.remove) {
                    element.remove();
                }
                break;
            case "style":
                // Apply styles
                if (element && properties) {
                    Object.keys(properties).forEach(prop => {
                        element.style(prop, properties[prop]);
                    });
                }
                break;
            case "attribute":
                // Apply attributes
                if (element && properties) {
                    Object.keys(properties).forEach(prop => {
                        element.attr(prop, properties[prop]);
                    });
                }
                break;
        }
    }

    function setUpdateStrategy(strategy: "immediate" | "debounced" | "throttled" | "batched"): PerformanceManager {
        console.log(`MintWaterfall: Update strategy set to ${strategy}`);
        return performanceManager;
    }

    function updateFPS(): void {
        frameCount++;
        const currentTime = performance.now();

        if (currentTime - lastFpsTime >= 1000) {
            performanceMetrics.fps = Math.round((frameCount * 1000) / (currentTime - lastFpsTime));
            performanceMetrics.averageFrameTime = (currentTime - lastFpsTime) / frameCount;
            frameCount = 0;
            lastFpsTime = currentTime;
        }

        performanceMetrics.lastFrameTime = currentTime;
    }

    function createDashboard(): HTMLElement {
        const dashboard = document.createElement("div");
        dashboard.className = "mintwaterfall-performance-dashboard";
        dashboard.style.cssText = `
            position: fixed;
            top: 10px;
            right: 10px;
            background: rgba(0, 0, 0, 0.8);
            color: white;
            padding: 10px;
            border-radius: 5px;
            font-family: monospace;
            font-size: 12px;
            z-index: 10000;
            max-width: 300px;
        `;

        return dashboard;
    }

    function updateDashboard(): void {
        if (!dashboardElement) return;

        const metrics = getMetrics();
        const memoryMB = (metrics.memoryUsage / 1024 / 1024).toFixed(2);
        const peakMemoryMB = (metrics.peakMemoryUsage / 1024 / 1024).toFixed(2);

        dashboardElement.innerHTML = `
            <div><strong>MintWaterfall Performance</strong></div>
            <div>FPS: ${metrics.fps}</div>
            <div>Render Time: ${metrics.renderTime.toFixed(2)}ms</div>
            <div>Memory: ${memoryMB}MB (Peak: ${peakMemoryMB}MB)</div>
            <div>Visible Elements: ${metrics.visibleElements}/${metrics.totalElements}</div>
            <div>Render Calls: ${metrics.renderCalls}</div>
            <div>Virtualization: ${virtualizationConfig.enabled ? "ON" : "OFF"}</div>
            <div>Pool Hit Rate: ${
                memoryPool.hitCount + memoryPool.missCount > 0
                    ? ((memoryPool.hitCount / (memoryPool.hitCount + memoryPool.missCount)) * 100).toFixed(1)
                    : 0
            }%</div>
        `;
    }

    function enableDashboard(container?: HTMLElement): PerformanceManager {
        if (!dashboardElement) {
            dashboardElement = createDashboard();
        }

        const targetContainer = container || document.body;
        if (targetContainer && !targetContainer.contains(dashboardElement)) {
            targetContainer.appendChild(dashboardElement);
        }

        updateDashboard();
        dashboardTimer ??= setInterval(updateDashboard, 500);

        return performanceManager;
    }

    function disableDashboard(): PerformanceManager {
        clearInterval(dashboardTimer);
        dashboardTimer = undefined;
        dashboardElement?.remove();
        dashboardElement = null;
        return performanceManager;
    }

    function getDashboard(): HTMLElement | null {
        return dashboardElement;
    }

    function optimizeMemory(): PerformanceManager {
        // Force garbage collection if available
        if ((window as any).gc) {
            (window as any).gc();
        }

        // Clear unused pools
        memoryPool.elements.forEach((pool, _type) => {
            if (pool.length > 50) {
                pool.splice(25); // Keep only recent 25 elements
            }
        });

        // Clear old profiler samples
        profilers.forEach(profiler => {
            if (profiler.samples.length > 50) {
                profiler.samples.splice(0, profiler.samples.length - 50);
            }
        });

        console.log("MintWaterfall: Memory optimization completed");
        return performanceManager;
    }

    function getRecommendations(): string[] {
        const recommendations: string[] = [];
        const metrics = getMetrics();

        if (metrics.totalElements > 5000 && !virtualizationConfig.enabled) {
            recommendations.push("Enable virtualization for improved performance with large datasets");
        }

        if (metrics.fps < 30) {
            recommendations.push("Consider reducing visual complexity or enabling performance optimizations");
        }

        if (metrics.memoryUsage > 100 * 1024 * 1024) {
            // 100MB
            recommendations.push("Memory usage is high - consider enabling memory pooling or reducing data size");
        }

        if (metrics.renderTime > 100) {
            recommendations.push("Render time is slow - consider batching updates or optimizing render operations");
        }

        const poolEfficiency = memoryPool.hitCount / (memoryPool.hitCount + memoryPool.missCount || 1);
        if (poolEfficiency < 0.5 && optimizationConfig.memoryPooling) {
            recommendations.push("Memory pool efficiency is low - consider adjusting pool size or strategy");
        }

        return recommendations;
    }

    const performanceManager: PerformanceManager = {
        enableVirtualization,
        disableVirtualization,
        optimizeRendering,
        profileOperation,
        getMetrics,
        resetMetrics,
        enableMemoryPooling,
        createRenderBatch,
        flushRenderBatch,
        setUpdateStrategy,
        getDashboard,
        enableDashboard,
        disableDashboard,
        optimizeMemory,
        getRecommendations,
    };

    return performanceManager;
}

// ============================================================================
// TYPE DEFINITIONS
// ============================================================================

export interface QuadTreeNode {
    x: number;
    y: number;
    data: any;
    index: number;
}

export interface VirtualScrollConfig {
    containerHeight: number;
    itemHeight: number;
    overscan: number; // Number of items to render outside visible area
    threshold: number; // Minimum items before virtualization kicks in
}

export interface AdvancedPerformanceMetrics {
    renderTime: number;
    dataProcessingTime: number;
    memoryUsage: number;
    frameRate: number;
    itemsRendered: number;
    totalItems: number;
    virtualizationActive: boolean;
}

export interface SpatialIndex {
    quadTree: d3.Quadtree<QuadTreeNode>;
    search(x: number, y: number, radius?: number): QuadTreeNode[];
    findNearest(x: number, y: number): QuadTreeNode | undefined;
    add(node: QuadTreeNode): void;
    remove(node: QuadTreeNode): void;
    clear(): void;
    size(): number;
}

export interface VirtualScrollManager {
    getVisibleRange(scrollTop: number): { start: number; end: number };
    getVirtualizedData<T>(
        data: T[],
        scrollTop: number
    ): {
        visibleData: T[];
        offsetY: number;
        totalHeight: number;
        metrics: AdvancedPerformanceMetrics;
    };
    updateConfig(config: Partial<VirtualScrollConfig>): void;
    destroy(): void;
}

export interface CanvasRenderer {
    render(data: any[], scales: any): void;
    clear(): void;
    getCanvas(): HTMLCanvasElement;
    setDimensions(width: number, height: number): void;
    enableHighDPI(): void;
}

export interface AdvancedPerformanceSystem {
    // Spatial indexing
    createSpatialIndex(): SpatialIndex;

    // Virtual scrolling
    createVirtualScrollManager(config: VirtualScrollConfig): VirtualScrollManager;

    // Canvas rendering
    createCanvasRenderer(container: HTMLElement): CanvasRenderer;

    // Performance monitoring
    createPerformanceMonitor(): PerformanceMonitor;

    // Data optimization
    optimizeDataForRendering<T>(data: T[], maxItems?: number): T[];
    createDataSampler<T>(strategy: "uniform" | "random" | "importance"): (data: T[], count: number) => T[];
}

export interface PerformanceMonitor {
    startTiming(label: string): void;
    endTiming(label: string): number;
    getMetrics(): AdvancedPerformanceMetrics;
    getMemoryUsage(): number;
    trackFrameRate(): void;
    generateReport(): string;
}

// ============================================================================
// SPATIAL INDEXING IMPLEMENTATION
// ============================================================================

function createSpatialIndexImpl(): SpatialIndex {
    const quadTree = d3
        .quadtree<QuadTreeNode>()
        .x(d => d.x)
        .y(d => d.y);

    function search(x: number, y: number, radius: number = 10): QuadTreeNode[] {
        const results: QuadTreeNode[] = [];

        quadTree.visit((node, x1, y1, x2, y2) => {
            if (x1 > x + radius || y1 > y + radius || x2 < x - radius || y2 < y - radius) return true;
            if (!node.length) {
                // Coincident points share a leaf and are linked through next.
                let leaf: d3.QuadtreeLeaf<QuadTreeNode> | undefined = node;
                while (leaf) {
                    const point = leaf.data;
                    if (Math.hypot(point.x - x, point.y - y) <= radius) results.push(point);
                    leaf = leaf.next;
                }
            }
            return false;
        });

        return results;
    }

    function findNearest(x: number, y: number): QuadTreeNode | undefined {
        return quadTree.find(x, y);
    }

    function add(node: QuadTreeNode): void {
        quadTree.add(node);
    }

    function remove(node: QuadTreeNode): void {
        quadTree.remove(node);
    }

    function clear(): void {
        quadTree.removeAll(quadTree.data());
    }

    function size(): number {
        return quadTree.size();
    }

    return {
        quadTree,
        search,
        findNearest,
        add,
        remove,
        clear,
        size,
    };
}

// ============================================================================
// VIRTUAL SCROLLING IMPLEMENTATION
// ============================================================================

function checkedConfig(config: VirtualScrollConfig): VirtualScrollConfig {
    for (const key of ["containerHeight", "itemHeight"] as const) {
        if (!Number.isFinite(config[key]) || config[key] <= 0) throw new RangeError(`${key} must be positive and finite`);
    }
    for (const key of ["threshold", "overscan"] as const) {
        if (!Number.isSafeInteger(config[key]) || config[key] < 0) throw new RangeError(`${key} must be a nonnegative integer`);
    }
    return config;
}

function createVirtualScrollManagerImpl(
    config: VirtualScrollConfig,
    onUpdate?: (settings: VirtualScrollConfig) => void
): VirtualScrollManager {
    let currentConfig = checkedConfig({ ...config });
    const monitor = createPerformanceMonitorImpl();

    function getVisibleRange(scrollTop: number): { start: number; end: number } {
        scrollTop = Math.max(0, scrollTop || 0);
        const visibleStart = Math.floor(scrollTop / currentConfig.itemHeight);
        const visibleEnd = Math.ceil((scrollTop + currentConfig.containerHeight) / currentConfig.itemHeight);

        // Add overscan
        const start = Math.max(0, visibleStart - currentConfig.overscan);
        const end = visibleEnd + currentConfig.overscan;

        return { start, end };
    }

    function getVirtualizedData<T>(
        data: T[],
        scrollTop: number
    ): {
        visibleData: T[];
        offsetY: number;
        totalHeight: number;
        metrics: AdvancedPerformanceMetrics;
    } {
        const started = performance.now();
        const { itemHeight, containerHeight, threshold } = currentConfig;
        const totalHeight = data.length * itemHeight;
        const virtualizationActive = data.length >= threshold;
        const { start, end } = virtualizationActive
            ? getVisibleRange(Math.min(scrollTop, totalHeight - containerHeight))
            : { start: 0, end: data.length };
        const visibleData = virtualizationActive ? data.slice(start, end) : data;
        const elapsed = performance.now() - started;
        monitor.trackFrameRate();
        return {
            visibleData,
            offsetY: start * itemHeight,
            totalHeight,
            metrics: {
                ...monitor.getMetrics(),
                renderTime: elapsed,
                dataProcessingTime: elapsed,
                itemsRendered: visibleData.length,
                totalItems: data.length,
                virtualizationActive,
            },
        };
    }

    function updateConfig(newConfig: Partial<VirtualScrollConfig>): void {
        currentConfig = checkedConfig({ ...currentConfig, ...newConfig });
        onUpdate?.(currentConfig);
    }

    function destroy(): void {
        onUpdate = undefined;
    }

    return {
        getVisibleRange,
        getVirtualizedData,
        updateConfig,
        destroy,
    };
}

// ============================================================================
// CANVAS RENDERING IMPLEMENTATION
// ============================================================================

function createCanvasRendererImpl(container: HTMLElement): CanvasRenderer {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d")!;

    container.appendChild(canvas);

    function render(data: any[], scales: any): void {
        const { xScale, yScale } = scales;

        // Clear canvas
        context.clearRect(0, 0, canvas.width, canvas.height);

        // Set drawing properties for better performance
        context.save();

        // Render data points efficiently
        data.forEach((item, _index) => {
            const x = xScale(item.label) || 0;
            const y = yScale(item.value) || 0;
            const width = xScale.bandwidth ? xScale.bandwidth() : 20;
            const height = Math.abs(yScale(0) - y);

            // Use fillRect for better performance than path operations
            context.fillStyle = item.color || "#3498db";
            context.fillRect(x, Math.min(y, yScale(0)), width, height);

            // Add border if needed
            context.strokeStyle = "#ffffff";
            context.lineWidth = 1;
            context.strokeRect(x, Math.min(y, yScale(0)), width, height);
        });

        context.restore();
    }

    function clear(): void {
        context.clearRect(0, 0, canvas.width, canvas.height);
    }

    function getCanvas(): HTMLCanvasElement {
        return canvas;
    }

    function setDimensions(width: number, height: number): void {
        canvas.width = width;
        canvas.height = height;
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
    }

    function enableHighDPI(): void {
        const dpr = window.devicePixelRatio || 1;
        const rect = canvas.getBoundingClientRect();

        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;
        canvas.style.width = `${rect.width}px`;
        canvas.style.height = `${rect.height}px`;

        context.scale(dpr, dpr);
    }

    return {
        render,
        clear,
        getCanvas,
        setDimensions,
        enableHighDPI,
    };
}

// ============================================================================
// PERFORMANCE MONITORING IMPLEMENTATION
// ============================================================================

function createPerformanceMonitorImpl(currentWindow?: () => AdvancedPerformanceMetrics | undefined): PerformanceMonitor {
    const timings: Map<string, number> = new Map();
    const completed: Map<string, number[]> = new Map();
    let frameCount = 0;
    let frameStartTime = 0;
    let frameRate = 0;

    function startTiming(label: string): void {
        timings.set(label, performance.now());
    }

    function endTiming(label: string): number {
        const startTime = timings.get(label);
        if (startTime === undefined) {
            console.warn(`No start time found for timing label: ${label}`);
            return 0;
        }

        const duration = performance.now() - startTime;

        // Store completed timing
        if (!completed.has(label)) {
            completed.set(label, []);
        }
        completed.get(label)!.push(duration);

        // Keep only last 100 measurements
        const measurements = completed.get(label)!;
        if (measurements.length > 100) {
            measurements.shift();
        }

        timings.delete(label);
        return duration;
    }

    function getMetrics(): AdvancedPerformanceMetrics {
        const renderTimes = completed.get("render") || [];
        const processingTimes = completed.get("dataProcessing") || [];
        const window = currentWindow?.();

        return {
            renderTime: renderTimes.length > 0 ? d3.mean(renderTimes) || 0 : 0,
            dataProcessingTime: processingTimes.length > 0 ? d3.mean(processingTimes) || 0 : 0,
            memoryUsage: getMemoryUsage(),
            frameRate,
            itemsRendered: window?.itemsRendered ?? 0,
            totalItems: window?.totalItems ?? 0,
            virtualizationActive: window?.virtualizationActive ?? false,
        };
    }

    function trackFrameRate(): void {
        const now = performance.now();
        if (frameCount === 0) frameStartTime = now;
        const elapsed = now - frameStartTime;
        // The first frame establishes the start. Each subsequent frame completes one interval.
        if (elapsed > 0) frameRate = (1000 * frameCount) / elapsed;
        frameCount++;
    }

    function generateReport(): string {
        const metrics = getMetrics();
        return `
Performance Report:
- Average Render Time: ${metrics.renderTime.toFixed(2)}ms
- Average Processing Time: ${metrics.dataProcessingTime.toFixed(2)}ms
- Memory Usage: ${metrics.memoryUsage.toFixed(2)}MB
- Frame Rate: ${metrics.frameRate.toFixed(1)}fps
- Items Rendered: ${metrics.itemsRendered}/${metrics.totalItems}
- Virtualization: ${metrics.virtualizationActive ? "Active" : "Inactive"}
        `.trim();
    }

    return {
        startTiming,
        endTiming,
        getMetrics,
        getMemoryUsage,
        trackFrameRate,
        generateReport,
    };
}

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

function getMemoryUsage(): number {
    if ("memory" in performance) {
        const memory = (performance as any).memory;
        return memory.usedJSHeapSize / (1024 * 1024); // Convert to MB
    }
    return 0; // Memory API not available
}

// ============================================================================
// DATA OPTIMIZATION FUNCTIONS
// ============================================================================

function optimizeDataForRenderingImpl<T>(data: T[], maxItems: number = 1000): T[] {
    if (!(maxItems >= 1)) return [];
    if (data.length <= maxItems) {
        return data;
    }

    // Use uniform sampling to reduce data points while maintaining distribution
    const step = Math.ceil(data.length / maxItems);
    const optimized: T[] = [];

    for (let i = 0; i < data.length; i += step) {
        optimized.push(data[i]);
    }

    return optimized;
}

function createDataSamplerImpl<T>(strategy: "uniform" | "random" | "importance"): (data: T[], count: number) => T[] {
    if (strategy !== "uniform" && strategy !== "random" && strategy !== "importance") {
        throw new Error(`Unknown sampling strategy: ${strategy}`);
    }
    return (data, count) => {
        count = Math.floor(count);
        if (!(count > 0)) return [];
        if (count >= data.length) return data;
        if (strategy === "random") return d3.shuffle(data.slice()).slice(0, count);
        if (strategy === "importance" && count >= 2) {
            // Retain both end points and sample evenly between them.
            const middle = createDataSamplerImpl<T>("uniform")(data.slice(1, -1), count - 2);
            return [data[0], ...middle, data[data.length - 1]];
        }
        const step = data.length / count;
        return Array.from({ length: count }, (_, i) => data[Math.floor(i * step)]);
    };
}

// ============================================================================
// MAIN SYSTEM IMPLEMENTATION
// ============================================================================

export function createAdvancedPerformanceSystem(): AdvancedPerformanceSystem {
    return {
        createSpatialIndex: createSpatialIndexImpl,
        createVirtualScrollManager: createVirtualScrollManagerImpl,
        createCanvasRenderer: createCanvasRendererImpl,
        createPerformanceMonitor: createPerformanceMonitorImpl,
        optimizeDataForRendering: optimizeDataForRenderingImpl,
        createDataSampler: createDataSamplerImpl,
    };
}

// ============================================================================
// WATERFALL-SPECIFIC PERFORMANCE UTILITIES
// ============================================================================

/**
 * Create optimized spatial index for waterfall chart interactions
 * Enables O(log n) hover detection for large datasets
 */
export function createWaterfallSpatialIndex(data: Array<{ label: string; value: number }>, xScale: any, yScale: any): SpatialIndex {
    const spatialIndex = createSpatialIndexImpl();

    data.forEach((item, index) => {
        const x = (xScale(item.label) || 0) + (xScale.bandwidth ? xScale.bandwidth() / 2 : 0);
        const y = yScale(item.value) || 0;

        spatialIndex.add({
            x,
            y,
            data: item,
            index,
        });
    });

    return spatialIndex;
}

export interface VirtualWaterfallRenderer {
    virtualScrollManager: VirtualScrollManager;
    performanceMonitor: PerformanceMonitor;
    /** Recompute running totals after changing the data. */
    render(data: readonly VirtualWaterfallDatum[], scrollTop?: number): void;
    /** Move through the prepared data without recomputing the full series. */
    scrollTo(scrollTop: number): void;
    destroy(): void;
}

/** Draw a vertically scrollable waterfall with horizontal bars. */
export function createVirtualWaterfallRenderer(container: HTMLElement, config: VirtualScrollConfig): VirtualWaterfallRenderer {
    let settings = { ...config };
    let metrics: AdvancedPerformanceMetrics | undefined;
    let destroyed = false;
    const performanceMonitor = createPerformanceMonitorImpl(() => metrics);
    const virtualScrollManager = createVirtualScrollManagerImpl(config, next => {
        settings = next;
        layout(plot.viewport.scrollTop);
    });
    const plot = createVirtualPlot(container, draw);
    let rows: ReturnType<typeof plot.prepare> = [];

    function draw(): void {
        if (destroyed) return;
        performanceMonitor.startTiming("render");
        const visible = virtualScrollManager.getVirtualizedData(rows, plot.viewport.scrollTop);
        plot.draw(visible.visibleData, visible.offsetY, settings.itemHeight, rows.length);
        metrics = visible.metrics;
        performanceMonitor.endTiming("render");
        performanceMonitor.trackFrameRate();
    }

    function scrollTo(top: number): void {
        const limit = rows.length * settings.itemHeight - settings.containerHeight;
        plot.viewport.scrollTop = Math.max(0, Math.min(top || 0, limit));
        draw();
    }

    function layout(top: number): void {
        plot.size(settings.containerHeight, rows.length * settings.itemHeight);
        scrollTo(top);
    }

    function render(data: readonly VirtualWaterfallDatum[], scrollTop = 0): void {
        if (destroyed) throw new Error("Virtual waterfall has been destroyed");
        performanceMonitor.startTiming("dataProcessing");
        rows = plot.prepare(data);
        performanceMonitor.endTiming("dataProcessing");
        layout(scrollTop);
    }

    function destroy(): void {
        destroyed = true;
        rows = [];
        metrics = undefined;
        virtualScrollManager.destroy();
        plot.destroy();
    }

    return { virtualScrollManager, performanceMonitor, render, scrollTo, destroy };
}

// Default export for convenience
export default createAdvancedPerformanceSystem;
