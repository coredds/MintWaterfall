// MintWaterfall Advanced Interactions
// Sophisticated D3.js interaction capabilities for enhanced waterfall analysis

import * as d3 from "d3";
import { drag, forceSimulation, forceCenter, forceCollide } from "d3";

// ============================================================================
// TYPE DEFINITIONS
// ============================================================================

export interface DragConfig {
    enabled: boolean;
    axis: "both" | "horizontal" | "vertical";
    constraints?: {
        minValue?: number;
        maxValue?: number;
        snapToGrid?: boolean;
        gridSize?: number;
    };
    onDragStart?: (event: d3.D3DragEvent<any, any, any>, data: any) => void;
    onDrag?: (event: d3.D3DragEvent<any, any, any>, data: any) => void;
    onDragEnd?: (event: d3.D3DragEvent<any, any, any>, data: any) => void;
}

export interface VoronoiConfig {
    enabled: boolean;
    extent: [[number, number], [number, number]];
    showCells?: boolean;
    cellOpacity?: number;
    onCellEnter?: (event: MouseEvent, data: any) => void;
    onCellLeave?: (event: MouseEvent, data: any) => void;
    onCellClick?: (event: MouseEvent, data: any) => void;
}

export interface ForceSimulationConfig {
    enabled: boolean;
    forces: {
        collision?: boolean;
        centering?: boolean;
        positioning?: boolean;
        links?: boolean;
    };
    strength: {
        collision?: number;
        centering?: number;
        positioning?: number;
        links?: number;
    };
    duration?: number;
    onTick?: (simulation: d3.Simulation<any, any>) => void;
    onEnd?: (simulation: d3.Simulation<any, any>) => void;
}

export interface InteractionSystem {
    // Drag functionality
    enableDrag(config: DragConfig): void;
    disableDrag(): void;
    updateDragConstraints(constraints: DragConfig["constraints"]): void;

    // Enhanced hover detection (simplified approach)
    enableEnhancedHover(config: VoronoiConfig): void;
    disableEnhancedHover(): void;
    updateHoverExtent(extent: [[number, number], [number, number]]): void;

    // Force simulation for dynamic layouts
    startForceSimulation(config: ForceSimulationConfig): d3.Simulation<any, any>;
    stopForceSimulation(): void;
    updateForces(forces: ForceSimulationConfig["forces"]): void;

    // Combined interaction management
    setInteractionMode(mode: "drag" | "voronoi" | "force" | "combined" | "none"): void;
    getActiveInteractions(): string[];

    // Data management
    updateData(data: any[]): void;

    // Event management
    on(event: string, callback: (...args: any[]) => any): void;
    off(event: string): void;
    trigger(event: string, data?: any): void;
}

// ============================================================================
// ADVANCED INTERACTION SYSTEM IMPLEMENTATION
// ============================================================================

export function createAdvancedInteractionSystem(
    container: d3.Selection<any, any, any, any>,
    xScale: d3.ScaleLinear<number, number> | d3.ScaleBand<string>,
    yScale: d3.ScaleLinear<number, number>
): InteractionSystem {
    // Internal state
    let dragBehavior: d3.DragBehavior<any, any, any> | null = null;
    let dragConstraints: DragConfig["constraints"];
    const gestures = new Map<string | number, { bar: SVGElement; restore: () => void }>();
    let hoverConfig: VoronoiConfig | null = null;
    let restoreHover: (() => void) | undefined;
    type SimulationState = { simulation: d3.Simulation<any, any>; config: ForceSimulationConfig };
    let currentSimulation: SimulationState | null = null;
    let currentData: any[] = [];
    const eventListeners: Map<string, ((...args: any[]) => any)[]> = new Map();

    // ========================================================================
    // DRAG FUNCTIONALITY (d3.drag)
    // ========================================================================

    function enableDrag(config: DragConfig): void {
        if (!config || !config.enabled) {
            disableDrag();
            return;
        }

        dragConstraints = config.constraints;
        dragBehavior = drag<any, any>()
            .on("start", function (event, d) {
                // The pointer may leave the bar after the gesture starts.
                const bar = this.classList.contains("hover-zone") ? findBar(d) : this;
                if (!bar || !d) return;
                clearHover();
                gestures.set(event.identifier, { bar, restore: emphasize(bar, false) });

                if (config.onDragStart) {
                    config.onDragStart(event, d);
                }

                trigger("dragStart", { event, data: d });
            })
            .on("drag", (event, d) => {
                const gesture = gestures.get(event.identifier);
                if (!gesture) return;
                const bar = d3.select(gesture.bar);
                let newValue = barValue(d);

                // Handle axis constraints
                if (config.axis === "vertical" || config.axis === "both") {
                    const newY = event.y;
                    newValue = yScale.invert(newY);

                    // Apply constraints
                    if (dragConstraints) {
                        const { minValue, maxValue, snapToGrid, gridSize } = dragConstraints;
                        if (snapToGrid && gridSize && gridSize > 0) {
                            newValue = Math.round(newValue / gridSize) * gridSize;
                        }
                        if (minValue !== undefined) newValue = Math.max(minValue, newValue);
                        if (maxValue !== undefined) newValue = Math.min(maxValue, newValue);
                    }

                    // Update visual position
                    const barHeight = Math.abs(yScale(0) - yScale(newValue));
                    const barY = Math.min(yScale(newValue), yScale(0));

                    bar.attr("y", barY).attr("height", barHeight);

                    // Update data
                    d.value = newValue;
                    if (d.stacks && d.stacks.length > 0) {
                        d.stacks[0].value = newValue;
                    }
                }

                // Handle horizontal movement (for reordering)
                if (config.axis === "horizontal" || config.axis === "both") {
                    const newX = event.x;
                    // Implementation for horizontal dragging/reordering
                    const barWidth = parseFloat(bar.attr("width") || "0");
                    const origin = parseFloat(bar.attr("x") || "0");
                    bar.attr("transform", `translate(${newX - origin - barWidth / 2}, 0)`);
                }

                if (config.onDrag) {
                    config.onDrag(event, d);
                }

                trigger("drag", { event, data: d, newValue });
            })
            .on("end", (event, d) => {
                const gesture = gestures.get(event.identifier);
                if (!gesture) return;
                gesture.restore();
                gestures.delete(event.identifier);
                if (hoverConfig) renderHover(hoverConfig);

                if (config.onDragEnd) {
                    config.onDragEnd(event, d);
                }

                trigger("dragEnd", { event, data: d });
            });

        bindDrag();

        trigger("dragEnabled", config);
    }

    function bindDrag(): void {
        if (dragBehavior) container.selectAll(".bar, .hover-zone").call(dragBehavior);
    }

    function disableDrag(): void {
        if (dragBehavior) {
            container.selectAll(".bar, .hover-zone").on(".drag", null);
            for (const gesture of gestures.values()) gesture.restore();
            gestures.clear();
            dragBehavior = null;
            trigger("dragDisabled");
        }
    }

    function updateDragConstraints(constraints: DragConfig["constraints"]): void {
        dragConstraints = constraints;
        trigger("dragConstraintsUpdated", constraints);
    }

    // ========================================================================
    // ENHANCED HOVER DETECTION (Simplified approach)
    // ========================================================================

    function enableEnhancedHover(config: VoronoiConfig): void {
        if (!config || !config.enabled) {
            disableEnhancedHover();
            return;
        }

        hoverConfig = { ...config };
        renderHover(hoverConfig);
        trigger("enhancedHoverEnabled", config);
    }

    function renderHover(config: VoronoiConfig): void {
        clearHover();
        if (currentData.length === 0) {
            container.selectAll(".enhanced-hover-group").remove();
            return;
        }
        const [[x0, y0], [x1, y1]] = config.extent ?? defaultExtent();
        const clipX = (x: number) => Math.max(Math.min(x0, x1), Math.min(Math.max(x0, x1), x));
        const clipY = (y: number) => Math.max(Math.min(y0, y1), Math.min(Math.max(y0, y1), y));
        // A band may expand into padding, but never into the neighboring bar.
        const halfStep = "step" in xScale ? xScale.step() / 2 : Infinity;
        const halfWidth = (d: any) => Math.min(halfStep, getBarWidth(d) * 0.75);
        const left = (d: any) => clipX(getBarCenterX(d) - halfWidth(d));
        const top = (d: any) => clipY(Math.min(yScale(barValue(d)), yScale(0)) - 10);

        // Create enhanced hover zones around bars
        const hoverGroup = container.selectAll(".enhanced-hover-group").data([0]);

        const hoverGroupEnter = hoverGroup.enter().append("g").attr("class", "enhanced-hover-group");

        const hoverGroupMerged = hoverGroupEnter.merge(hoverGroup as any);

        // Add enhanced hover zones
        const zones = hoverGroupMerged.selectAll(".hover-zone").data(currentData);

        zones
            .enter()
            .append("rect")
            .attr("class", "hover-zone")
            .merge(zones as any)
            .attr("x", left)
            .attr("y", top)
            .attr("width", d => clipX(getBarCenterX(d) + halfWidth(d)) - left(d))
            .attr("height", d => clipY(Math.max(yScale(barValue(d)), yScale(0)) + 10) - top(d))
            .style("fill", config.showCells ? "currentColor" : "transparent")
            .style("fill-opacity", config.cellOpacity ?? 0.1)
            .style("pointer-events", "all")
            .on("mouseenter", function (event, d) {
                clearHover();
                const bar = findBar(d);
                if (bar && !gestures.size) restoreHover = emphasize(bar, true);
                if (config.onCellEnter) {
                    config.onCellEnter(event, d);
                }
                trigger("enhancedHoverEnter", { event, data: d });
            })
            .on("mouseleave", function (event, d) {
                clearHover();
                if (config.onCellLeave) {
                    config.onCellLeave(event, d);
                }
                trigger("enhancedHoverLeave", { event, data: d });
            })
            .on("click", function (event, d) {
                if (config.onCellClick) {
                    config.onCellClick(event, d);
                }
                trigger("enhancedHoverClick", { event, data: d });
            });

        zones.exit().remove();
        bindDrag();
    }

    function disableEnhancedHover(): void {
        clearHover();
        if (hoverConfig) container.selectAll(".enhanced-hover-group").remove();
        hoverConfig = null;
        trigger("enhancedHoverDisabled");
    }

    function updateHoverExtent(extent: [[number, number], [number, number]]): void {
        if (hoverConfig) {
            hoverConfig.extent = extent;
            renderHover(hoverConfig);
        }
    }

    // ========================================================================
    // FORCE SIMULATION FOR DYNAMIC LAYOUTS (d3.forceSimulation)
    // ========================================================================

    function configureForces({ simulation, config }: SimulationState): void {
        const { forces, strength = {} } = config;
        const [left, right] = xScale.range();
        const [bottom, top] = yScale.range();
        simulation.force(
            "collision",
            forces.collision
                ? forceCollide()
                      .radius(d => getBarWidth(d) / 2 + 5)
                      .strength(strength.collision ?? 0.7)
                : null
        );
        simulation.force(
            "center",
            forces.centering ? forceCenter((left + right) / 2, (bottom + top) / 2).strength(strength.centering ?? 0.1) : null
        );
        simulation.force("x", forces.positioning ? d3.forceX(getBarCenterX).strength(strength.positioning ?? 0.5) : null);
        simulation.force("y", forces.positioning ? d3.forceY(getBarCenterY).strength(strength.positioning ?? 0.5) : null);
        if (forces.links && currentData.length > 1) {
            const links = currentData.slice(1).map((target, i) => ({ source: currentData[i], target }));
            simulation.force(
                "link",
                d3
                    .forceLink(links)
                    .distance(50)
                    .strength(strength.links ?? 0.3)
            );
        } else {
            simulation.force("link", null);
        }
    }

    function startForceSimulation(config: ForceSimulationConfig): d3.Simulation<any, any> {
        stopForceSimulation();
        if (!config?.enabled || currentData.length === 0) return forceSimulation<any, any>([]).stop();

        const simulation = forceSimulation<any, any>(currentData);
        const state = { simulation, config: { ...config } };
        currentSimulation = state;
        configureForces(state);
        simulation.on("tick", () => {
            if (currentSimulation !== state) return;
            updateBarPositions();
            config.onTick?.(simulation);
            trigger("forceTick", simulation);
        });
        simulation.on("end", () => {
            if (currentSimulation !== state) return;
            currentSimulation = null;
            config.onEnd?.(simulation);
            trigger("forceEnd", simulation);
        });
        if (config.duration) simulation.alphaDecay(1 - Math.pow(simulation.alphaMin(), 1 / config.duration));
        trigger("forceSimulationStarted", config);
        return simulation;
    }

    function stopForceSimulation(): void {
        if (!currentSimulation) return;
        currentSimulation.simulation.stop();
        currentSimulation = null;
        trigger("forceSimulationStopped");
    }

    function updateForces(forces: ForceSimulationConfig["forces"]): void {
        if (!currentSimulation) return;
        currentSimulation.config.forces = forces;
        configureForces(currentSimulation);
        currentSimulation.simulation.alpha(1).restart();
        trigger("forcesUpdated", forces);
    }

    // ========================================================================
    // INTERACTION MODE MANAGEMENT
    // ========================================================================

    function setInteractionMode(mode: "drag" | "voronoi" | "force" | "combined" | "none"): void {
        // Disable all interactions first
        disableDrag();
        disableEnhancedHover();
        stopForceSimulation();

        switch (mode) {
            case "drag":
                enableDrag({
                    enabled: true,
                    axis: "vertical",
                    constraints: { snapToGrid: true, gridSize: 10 },
                });
                break;

            case "voronoi":
                enableEnhancedHover({
                    enabled: true,
                    extent: defaultExtent(),
                });
                break;

            case "force":
                startForceSimulation({
                    enabled: true,
                    forces: { collision: true, positioning: true },
                    strength: { collision: 0.7, positioning: 0.5 },
                    duration: 1000,
                });
                break;

            case "combined":
                enableEnhancedHover({
                    enabled: true,
                    extent: defaultExtent(),
                });
                enableDrag({
                    enabled: true,
                    axis: "vertical",
                });
                break;

            case "none":
            default:
                // All interactions disabled
                break;
        }

        trigger("interactionModeChanged", mode);
    }

    function getActiveInteractions(): string[] {
        const active: string[] = [];
        if (dragBehavior) active.push("drag");
        if (hoverConfig && currentData.length) active.push("hover");
        if (currentSimulation) active.push("force");
        return active;
    }

    // ========================================================================
    // EVENT MANAGEMENT
    // ========================================================================

    function on(event: string, callback: (...args: any[]) => any): void {
        if (!eventListeners.has(event)) {
            eventListeners.set(event, []);
        }
        eventListeners.get(event)!.push(callback);
    }

    function off(event: string): void {
        eventListeners.delete(event);
    }

    function trigger(event: string, data?: any): void {
        const callbacks = eventListeners.get(event);
        if (callbacks) {
            callbacks.forEach(callback => callback(data));
        }
    }

    // ========================================================================
    // UTILITY FUNCTIONS
    // ========================================================================

    function getBarCenterX(d: any): number {
        const scale = xScale as any; // Type assertion for compatibility
        if (scale.bandwidth) {
            // Band scale
            return (scale(d.label) || 0) + scale.bandwidth() / 2;
        } else {
            // Linear scale - assume equal spacing
            return scale(parseFloat(d.label) || 0);
        }
    }

    function defaultExtent(): VoronoiConfig["extent"] {
        const [x0, x1] = xScale.range();
        const [y0, y1] = yScale.range();
        return [
            [Math.min(x0, x1), Math.min(y0, y1)],
            [Math.max(x0, x1), Math.max(y0, y1)],
        ];
    }

    function barValue(d: any): number {
        return d.value ?? d.stacks?.[0]?.value ?? 0;
    }

    function getBarCenterY(d: any): number {
        return yScale(barValue(d) / 2);
    }

    function getBarWidth(_d: any): number {
        const scale = xScale as any; // Type assertion for compatibility
        if (scale.bandwidth) {
            return scale.bandwidth();
        }
        return 40; // Default width for linear scales
    }

    function findBar(data: any) {
        return container
            .selectAll<SVGElement, unknown>(".bar")
            .filter(d => d === data)
            .node();
    }

    function emphasize(element: SVGElement, hover: boolean) {
        const bar = d3.select(element);
        const stroke = bar.attr("stroke");
        const width = bar.attr("stroke-width");
        const opacity = bar.attr("opacity");
        bar.attr("stroke", "#ff6b6b").attr("stroke-width", 2);
        if (hover) bar.attr("opacity", 0.8);
        return () => {
            bar.attr("stroke", stroke).attr("stroke-width", width);
            if (hover) bar.attr("opacity", opacity);
        };
    }

    function clearHover(): void {
        restoreHover?.();
        restoreHover = undefined;
    }

    function updateBarPositions(): void {
        container
            .selectAll<SVGGraphicsElement, unknown>(".bar")
            .data(currentData)
            .attr("transform", function (d) {
                // Simulation coordinates describe centers. Preserve each bar's original geometry.
                const cx = Number(this.getAttribute("x")) + Number(this.getAttribute("width") ?? getBarWidth(d)) / 2;
                const cy = Number(this.getAttribute("y")) + Number(this.getAttribute("height")) / 2;
                const x = d.x ?? getBarCenterX(d);
                const y = d.y ?? getBarCenterY(d);
                return `translate(${x - cx}, ${y - cy})`;
            });
    }

    // ========================================================================
    // PUBLIC API
    // ========================================================================

    // Method to update data for interactions
    function updateData(data: any[]): void {
        currentData = data;

        if (hoverConfig) renderHover(hoverConfig);
        else bindDrag();

        if (!currentSimulation) return;
        if (!data.length) return stopForceSimulation();
        // A D3 link retains references to its original source and target objects.
        currentSimulation.simulation.force("link", null).nodes(data);
        configureForces(currentSimulation);
        currentSimulation.simulation.alpha(1).restart();
    }

    return {
        enableDrag,
        disableDrag,
        updateDragConstraints,
        enableEnhancedHover,
        disableEnhancedHover,
        updateHoverExtent,
        startForceSimulation,
        stopForceSimulation,
        updateForces,
        setInteractionMode,
        getActiveInteractions,
        updateData,
        on,
        off,
        trigger,
    };
}

// ============================================================================
// SPECIALIZED WATERFALL INTERACTION UTILITIES
// ============================================================================

/**
 * Create drag behavior specifically optimized for waterfall charts
 */
export function createWaterfallDragBehavior(
    onValueChange: (data: any, newValue: number) => void,
    constraints?: { min?: number; max?: number }
): DragConfig {
    return {
        enabled: true,
        axis: "vertical",
        constraints: {
            minValue: constraints?.min,
            maxValue: constraints?.max,
            snapToGrid: true,
            gridSize: 100, // Snap to hundreds
        },
        onDrag: (event, data) => {
            if (onValueChange) {
                onValueChange(data, data.value);
            }
        },
    };
}

/**
 * Create voronoi configuration optimized for waterfall hover detection
 */
export function createWaterfallVoronoiConfig(
    chartWidth: number,
    chartHeight: number,
    margin: { top: number; right: number; bottom: number; left: number }
): VoronoiConfig {
    return {
        enabled: true,
        extent: [
            [margin.left, margin.top],
            [chartWidth - margin.right, chartHeight - margin.bottom],
        ],
        showCells: false,
        cellOpacity: 0.1,
    };
}

/**
 * Create force simulation for animated waterfall reordering
 */
export function createWaterfallForceConfig(animationDuration: number = 1000): ForceSimulationConfig {
    return {
        enabled: true,
        forces: {
            collision: true,
            positioning: true,
            centering: false,
            links: false,
        },
        strength: {
            collision: 0.8,
            positioning: 0.6,
        },
        duration: animationDuration,
    };
}
