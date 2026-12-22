// MintWaterfall - D3.js compatible hierarchical layout system - TypeScript Version
// Implements d3.hierarchy, d3.treemap, d3.partition, and other layout algorithms with full type safety

import * as d3 from "d3";

// Type definitions for hierarchical layout system
export interface HierarchicalData {
    id?: string;
    name?: string;
    value?: number;
    data?: any;
    children?: HierarchicalData[];
}

export interface LayoutOptions {
    size?: [number, number];
    padding?: number;
    round?: boolean;
    type?: LayoutType;
    paddingInner?: number;
    paddingOuter?: number;
    paddingTop?: number;
    paddingRight?: number;
    paddingBottom?: number;
    paddingLeft?: number;
    ratio?: number;
    orientation?: "horizontal" | "vertical";
    nodeSize?: [number, number] | null;
    separation?: ((a: d3.HierarchyNode<any>, b: d3.HierarchyNode<any>) => number) | null;
}

export interface HierarchyOptions {
    idAccessor?: (d: any) => string;
    parentAccessor?: (d: any) => string | null;
    valueAccessor?: (d: any) => number;
    sort?: (a: d3.HierarchyNode<any>, b: d3.HierarchyNode<any>) => number;
    includeRoot?: boolean;
    includeInternal?: boolean;
    maxDepth?: number;
}

export interface ExtractionOptions {
    includeRoot?: boolean;
    includeInternal?: boolean;
    maxDepth?: number;
}

export interface ConversionOptions extends ExtractionOptions {
    colorScale?: any;
}

export interface ExtractedNode {
    id: string;
    name: string;
    value: number;
    depth: number;
    height: number;
    parent: string | null;
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    r?: number;
    originalData: any;
}

export interface WaterfallStackItem {
    value: number;
    color: string;
    label: string;
}

export interface WaterfallFormatNode {
    label: string;
    stacks: WaterfallStackItem[];
    hierarchyData: {
        id: string;
        depth: number;
        height: number;
        parent: string | null;
        x0: number;
        y0: number;
        x1: number;
        y1: number;
        r?: number;
    };
}

export type LayoutType = "treemap" | "partition" | "pack" | "cluster" | "tree";

export interface PartitionOptions {
    orientation: "horizontal" | "vertical";
}

export interface TreeOptions {
    nodeSize: [number, number] | null;
    separation: ((a: d3.HierarchyNode<any>, b: d3.HierarchyNode<any>) => number) | null;
}

// Extended interfaces for D3 hierarchy nodes with layout properties
export interface LayoutNode extends d3.HierarchyNode<any> {
    x0?: number;
    y0?: number;
    x1?: number;
    y1?: number;
    r?: number;
}

export interface HierarchicalLayout {
    (data: d3.HierarchyNode<any>): LayoutNode;
    size(): [number, number];
    size(size: [number, number]): HierarchicalLayout;
    padding(): number;
    padding(padding: number): HierarchicalLayout;
    paddingInner(): number;
    paddingInner(padding: number): HierarchicalLayout;
    paddingOuter(): number;
    paddingOuter(padding: number): HierarchicalLayout;
    paddingTop(): number;
    paddingTop(padding: number): HierarchicalLayout;
    paddingRight(): number;
    paddingRight(padding: number): HierarchicalLayout;
    paddingBottom(): number;
    paddingBottom(padding: number): HierarchicalLayout;
    paddingLeft(): number;
    paddingLeft(padding: number): HierarchicalLayout;
    round(): boolean;
    round(round: boolean): HierarchicalLayout;
    ratio(): number;
    ratio(ratio: number): HierarchicalLayout;
    type(): LayoutType;
    type(type: LayoutType): HierarchicalLayout;
    partitionOrientation(): "horizontal" | "vertical";
    partitionOrientation(orientation: "horizontal" | "vertical"): HierarchicalLayout;
    nodeSize(): [number, number] | null;
    nodeSize(size: [number, number] | null): HierarchicalLayout;
    separation(): ((a: d3.HierarchyNode<any>, b: d3.HierarchyNode<any>) => number) | null;
    separation(separation: ((a: d3.HierarchyNode<any>, b: d3.HierarchyNode<any>) => number) | null): HierarchicalLayout;
}

export interface HierarchyLayouts {
    treemap(data: HierarchicalData | any[], options?: LayoutOptions & HierarchyOptions): LayoutNode;
    partition(data: HierarchicalData | any[], options?: LayoutOptions & HierarchyOptions): LayoutNode;
    pack(data: HierarchicalData | any[], options?: LayoutOptions & HierarchyOptions): LayoutNode;
}

function packHierarchy<T>(root: d3.HierarchyNode<T>, size: [number, number], padding: number) {
    const pack = d3.pack<T>().size(size);
    // D3's default radius calculation divides by the root radius when fitting the pack.
    if (root.value === 0) pack.radius(() => 0);
    else pack.padding(padding);
    return pack(root);
}

/**
 * Creates a hierarchical layout system for advanced data visualization
 * @returns {HierarchicalLayout} Layout system API
 */
export function createHierarchicalLayout(): HierarchicalLayout {
    let size: [number, number] = [800, 400];
    let padding = 0;
    let round = false;
    let layoutType: LayoutType = "treemap";
    let paddingInner: number | undefined;
    let paddingOuter: number | undefined;
    let paddingTop: number | undefined;
    let paddingRight: number | undefined;
    let paddingBottom: number | undefined;
    let paddingLeft: number | undefined;
    let ratio = 1.618033988749895; // Golden ratio by default

    // Additional layout-specific options
    const partitionOptions: PartitionOptions = {
        orientation: "horizontal",
    };

    const treeOptions: TreeOptions = {
        nodeSize: null,
        separation: null,
    };

    /**
     * Main layout function that processes hierarchical data
     * @param {d3.HierarchyNode<any>} data - d3.hierarchy compatible data
     * @returns {LayoutNode} Processed layout data
     */
    function layout(data: d3.HierarchyNode<any>): LayoutNode {
        if (!data) {
            console.error("MintWaterfall: No hierarchical data provided to layout");
            throw new Error("No hierarchical data provided");
        }

        // Ensure we have a d3.hierarchy object with proper sum calculation
        const root = data;

        // Apply the selected layout
        switch (layoutType) {
            case "treemap":
                return applyTreemapLayout(root);
            case "partition":
                return applyPartitionLayout(root);
            case "pack":
                return applyPackLayout(root);
            case "cluster":
                return applyClusterLayout(root);
            case "tree":
                return applyTreeLayout(root);
            default:
                console.warn(`MintWaterfall: Unknown layout type '${layoutType}', falling back to treemap`);
                return applyTreemapLayout(root);
        }
    }

    /**
     * Applies treemap layout to hierarchical data
     * @param {d3.HierarchyNode<any>} root - d3.hierarchy data
     * @returns {d3.HierarchyNode<any>} Processed layout data
     */
    function applyTreemapLayout(root: d3.HierarchyNode<any>): LayoutNode {
        const treemap = d3.treemap().size(size).round(round).padding(padding).tile(d3.treemapSquarify.ratio(ratio));

        // Apply additional padding options if they exist
        if (paddingInner !== undefined) treemap.paddingInner(paddingInner);
        if (paddingOuter !== undefined) treemap.paddingOuter(paddingOuter);
        if (paddingTop !== undefined) treemap.paddingTop(paddingTop);
        if (paddingRight !== undefined) treemap.paddingRight(paddingRight);
        if (paddingBottom !== undefined) treemap.paddingBottom(paddingBottom);
        if (paddingLeft !== undefined) treemap.paddingLeft(paddingLeft);

        return treemap(root) as LayoutNode;
    }

    /**
     * Applies partition layout to hierarchical data
     * @param {d3.HierarchyNode<any>} root - d3.hierarchy data
     * @returns {LayoutNode} Processed layout data
     */
    function applyPartitionLayout(root: d3.HierarchyNode<any>): LayoutNode {
        const vertical = partitionOptions.orientation === "vertical";
        const partitionLayout = d3
            .partition()
            .size(vertical ? [size[1], size[0]] : size)
            .round(round)
            .padding(padding);

        // Apply partition layout
        const result = partitionLayout(root) as LayoutNode;

        // Handle orientation for partition layout
        if (vertical) {
            // Swap x/y coordinates and dimensions for vertical orientation
            result.each((node: LayoutNode) => {
                [node.x0, node.y0] = [node.y0, node.x0];
                [node.x1, node.y1] = [node.y1, node.x1];
            });
        }

        return result;
    }

    /**
     * Applies pack layout to hierarchical data
     * @param {d3.HierarchyNode<any>} root - d3.hierarchy data
     * @returns {LayoutNode} Processed layout data
     */
    function applyPackLayout(root: d3.HierarchyNode<any>): LayoutNode {
        return packHierarchy(root, size, padding) as LayoutNode;
    }

    /**
     * Applies cluster layout to hierarchical data
     * @param {d3.HierarchyNode<any>} root - d3.hierarchy data
     * @returns {LayoutNode} Processed layout data
     */
    function applyClusterLayout(root: d3.HierarchyNode<any>): LayoutNode {
        const clusterLayout = d3.cluster().size(size);

        if (treeOptions.nodeSize) {
            clusterLayout.nodeSize(treeOptions.nodeSize);
        }

        if (treeOptions.separation) {
            clusterLayout.separation(treeOptions.separation);
        }

        return clusterLayout(root) as LayoutNode;
    }

    /**
     * Applies tree layout to hierarchical data
     * @param {d3.HierarchyNode<any>} root - d3.hierarchy data
     * @returns {LayoutNode} Processed layout data
     */
    function applyTreeLayout(root: d3.HierarchyNode<any>): LayoutNode {
        const treeLayout = d3.tree().size(size);

        if (treeOptions.nodeSize) {
            treeLayout.nodeSize(treeOptions.nodeSize);
        }

        if (treeOptions.separation) {
            treeLayout.separation(treeOptions.separation);
        }

        return treeLayout(root) as LayoutNode;
    }

    // Create layout object with simple object assignment
    const hierarchicalLayout = layout as any;

    // Add chainable methods
    hierarchicalLayout.size = function (_?: [number, number]) {
        return arguments.length ? ((size = _!), hierarchicalLayout) : size;
    };

    hierarchicalLayout.padding = function (_?: number) {
        return arguments.length ? ((padding = _!), hierarchicalLayout) : padding;
    };

    hierarchicalLayout.paddingInner = function (_?: number) {
        return arguments.length ? ((paddingInner = _!), hierarchicalLayout) : (paddingInner ?? padding);
    };

    hierarchicalLayout.paddingOuter = function (_?: number) {
        return arguments.length ? ((paddingOuter = _!), hierarchicalLayout) : (paddingOuter ?? padding);
    };

    hierarchicalLayout.paddingTop = function (_?: number) {
        return arguments.length ? ((paddingTop = _!), hierarchicalLayout) : (paddingTop ?? paddingOuter ?? padding);
    };

    hierarchicalLayout.paddingRight = function (_?: number) {
        return arguments.length ? ((paddingRight = _!), hierarchicalLayout) : (paddingRight ?? paddingOuter ?? padding);
    };

    hierarchicalLayout.paddingBottom = function (_?: number) {
        return arguments.length ? ((paddingBottom = _!), hierarchicalLayout) : (paddingBottom ?? paddingOuter ?? padding);
    };

    hierarchicalLayout.paddingLeft = function (_?: number) {
        return arguments.length ? ((paddingLeft = _!), hierarchicalLayout) : (paddingLeft ?? paddingOuter ?? padding);
    };

    hierarchicalLayout.round = function (_?: boolean) {
        return arguments.length ? ((round = _!), hierarchicalLayout) : round;
    };

    hierarchicalLayout.ratio = function (_?: number) {
        return arguments.length ? ((ratio = _!), hierarchicalLayout) : ratio;
    };

    hierarchicalLayout.type = function (_?: LayoutType) {
        return arguments.length ? ((layoutType = _!), hierarchicalLayout) : layoutType;
    };

    hierarchicalLayout.partitionOrientation = function (_?: "horizontal" | "vertical") {
        return arguments.length ? ((partitionOptions.orientation = _!), hierarchicalLayout) : partitionOptions.orientation;
    };

    hierarchicalLayout.nodeSize = function (_?: [number, number] | null) {
        return arguments.length ? ((treeOptions.nodeSize = _!), hierarchicalLayout) : treeOptions.nodeSize;
    };

    hierarchicalLayout.separation = function (_?: ((a: d3.HierarchyNode<any>, b: d3.HierarchyNode<any>) => number) | null) {
        return arguments.length ? ((treeOptions.separation = _!), hierarchicalLayout) : treeOptions.separation;
    };

    return hierarchicalLayout as HierarchicalLayout;
}

/**
 * Helper function to create hierarchical data structure from flat data
 * @param {any[]} data - Flat data array
 * @param {(d: any) => string} idAccessor - Function to get node ID
 * @param {(d: any) => string | null} parentAccessor - Function to get parent ID
 * @param {(d: any) => number} valueAccessor - Function to get node value
 * @returns {HierarchicalData | null} Hierarchical data structure
 */
export function createHierarchyFromFlatData(
    data: any[],
    idAccessor: (d: any) => string,
    parentAccessor: (d: any) => string | null,
    valueAccessor?: (d: any) => number
): HierarchicalData | null {
    if (!data || !Array.isArray(data) || data.length === 0) {
        console.error("MintWaterfall: Invalid data provided to createHierarchyFromFlatData");
        return null;
    }

    const nodes = new Map<string, HierarchicalData>();
    for (const item of data) {
        const id = idAccessor(item);
        if (!id || nodes.has(id)) return null;
        nodes.set(id, { id, name: id, data: item, value: valueAccessor ? valueAccessor(item) : item.value, children: [] });
    }

    // Keep the synthetic parent separate from user ids, including a literal "root".
    let rootId = "root";
    while (nodes.has(rootId)) rootId = "_" + rootId;
    const root: HierarchicalData = { id: rootId, name: "Root", children: [] };
    for (const node of nodes.values()) {
        const parentId = parentAccessor(node.data);
        const parent = parentId ? nodes.get(parentId) : root;
        if (!parent) return null;
        parent.children!.push(node);
    }

    // Every node has one parent. Any component unreachable from root contains a cycle.
    const pending = [root];
    let reached = 0;
    while (pending.length) {
        for (const child of pending.pop()!.children!) {
            pending.push(child);
            reached++;
        }
    }
    return reached === nodes.size ? root : null;
}

/**
 * Creates a d3.hierarchy object from data
 * @param {HierarchicalData | any[]} data - Hierarchical data or flat data array
 * @param {HierarchyOptions} options - Configuration options
 * @returns {d3.HierarchyNode<any> | null} d3.hierarchy object
 */
export function createHierarchy(data: HierarchicalData | any[], options: HierarchyOptions = {}): d3.HierarchyNode<any> | null {
    if (!data) {
        console.error("MintWaterfall: No data provided to createHierarchy");
        return null;
    }

    let root: HierarchicalData | null;
    let leafValue = options.valueAccessor;
    if (Array.isArray(data) && options.idAccessor && options.parentAccessor) {
        root = createHierarchyFromFlatData(data, options.idAccessor, options.parentAccessor, leafValue);
        // The accessor takes original records, so apply it only during conversion.
        leafValue = undefined;
    } else {
        root = Array.isArray(data) ? { name: "Root", children: data } : data;
    }
    if (!root) return null;

    const hierarchy = d3.hierarchy(root).sum(d => {
        if (d.children?.length) return 0;
        return leafValue ? leafValue(d) : (d.value ?? 0);
    });

    // Apply sorting if provided
    if (options.sort) {
        hierarchy.sort(options.sort);
    }

    return hierarchy;
}

/**
 * Helper function to extract data from a hierarchical layout
 * @param {d3.HierarchyNode<any>} layoutData - Processed layout data
 * @param {ExtractionOptions} options - Extraction options
 * @returns {ExtractedNode[]} Extracted data
 */
export function extractLayoutData(layoutData: LayoutNode, options: ExtractionOptions = {}): ExtractedNode[] {
    if (!layoutData) {
        console.error("MintWaterfall: No layout data provided to extractLayoutData");
        return [];
    }

    const result: ExtractedNode[] = [];
    const includeRoot = options.includeRoot || false;
    const includeInternal = options.includeInternal || false;
    const maxDepth = options.maxDepth ?? Infinity;
    const ids = new Map<LayoutNode, string>();
    const reserved = new Set(layoutData.descendants().map(node => node.data.id));
    let nextId = 0;

    // Traverse the hierarchy
    layoutData.each((node: LayoutNode) => {
        // Assign ids before filtering so parents remain identifiable even when hidden.
        let id = node.data.id;
        if (!id) {
            do {
                id = `node-${nextId++}`;
            } while (reserved.has(id));
        }
        ids.set(node, id);
        if (node.depth > maxDepth) return;
        if (!node.parent && !includeRoot) return;
        if (node.parent && !includeInternal && node.children?.length) return;

        // Extract node data with proper type casting
        result.push({
            id,
            name: node.data.name || "",
            value: node.value ?? 0,
            depth: node.depth,
            height: node.height,
            parent: node.parent ? ids.get(node.parent)! : null,
            x0: node.x0 || 0,
            y0: node.y0 || 0,
            x1: node.x1 || 0,
            y1: node.y1 || 0,
            r: node.r,
            originalData: node.data,
        });
    });

    return result;
}

/**
 * Helper function to convert hierarchical layout to waterfall-compatible format
 * @param {d3.HierarchyNode<any>} layoutData - Processed layout data
 * @param {ConversionOptions} options - Conversion options
 * @returns {WaterfallFormatNode[]} Waterfall-compatible data
 */
export function convertToWaterfallFormat(layoutData: LayoutNode, options: ConversionOptions = {}): WaterfallFormatNode[] {
    if (!layoutData) {
        console.error("MintWaterfall: No layout data provided to convertToWaterfallFormat");
        return [];
    }

    const extractedData = extractLayoutData(layoutData, {
        includeRoot: options.includeRoot || false,
        includeInternal: options.includeInternal ?? true,
        maxDepth: options.maxDepth ?? 2,
    });

    // Generate color scale if not provided
    const colorScale = options.colorScale || d3.scaleOrdinal(d3.schemeCategory10);

    // Convert to waterfall format
    return extractedData.map(node => {
        return {
            label: node.name,
            stacks: [
                {
                    value: node.value,
                    color: typeof colorScale === "function" ? colorScale(node.depth.toString()) : colorScale,
                    label: node.value.toString(),
                },
            ],
            hierarchyData: {
                id: node.id,
                depth: node.depth,
                height: node.height,
                parent: node.parent,
                x0: node.x0,
                y0: node.y0,
                x1: node.x1,
                y1: node.y1,
                r: node.r,
            },
        };
    });
}

function runLayout(type: "treemap" | "partition" | "pack", data: HierarchicalData | any[], options: LayoutOptions & HierarchyOptions = {}) {
    const hierarchy = createHierarchy(data, options);
    if (!hierarchy) throw new Error("Failed to create hierarchy");
    const layout = createHierarchicalLayout()
        .type(type)
        .size(options.size ?? [800, 400])
        .padding(options.padding ?? 1)
        .round(options.round ?? false)
        .partitionOrientation(options.orientation ?? "horizontal");
    for (const key of ["paddingInner", "paddingOuter", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "ratio"] as const) {
        const value = options[key];
        if (value !== undefined) layout[key](value);
    }
    return layout(hierarchy);
}

export const hierarchyLayouts: HierarchyLayouts = {
    treemap: (data, options) => runLayout("treemap", data, options),
    partition: (data, options) => runLayout("partition", data, options),
    pack: (data, options) => runLayout("pack", data, options),
};

// ============================================================================
// TYPE DEFINITIONS
// ============================================================================

export interface AdvancedHierarchicalData {
    name: string;
    value?: number;
    children?: AdvancedHierarchicalData[];
    category?: string;
    level?: number;
    parent?: string;
    metadata?: any;
}

export interface TreemapConfig {
    width: number;
    height: number;
    padding: number;
    tile: any; // Simplified type for compatibility
    round: boolean;
    colorScale?: d3.ScaleOrdinal<string, string>;
    onNodeClick?: (node: d3.HierarchyRectangularNode<AdvancedHierarchicalData>) => void;
    onNodeHover?: (node: d3.HierarchyRectangularNode<AdvancedHierarchicalData>) => void;
}

export interface PartitionConfig {
    width: number;
    height: number;
    innerRadius?: number;
    outerRadius?: number;
    type: "sunburst" | "icicle";
    colorScale?: d3.ScaleOrdinal<string, string>;
    onNodeClick?: (node: d3.HierarchyRectangularNode<AdvancedHierarchicalData>) => void;
}

export interface ClusterConfig {
    width: number;
    height: number;
    nodeSize: [number, number];
    separation?: (a: d3.HierarchyPointNode<AdvancedHierarchicalData>, b: d3.HierarchyPointNode<AdvancedHierarchicalData>) => number;
    linkColor?: string;
    nodeColor?: string;
}

export interface PackConfig {
    width: number;
    height: number;
    padding: number;
    colorScale?: d3.ScaleOrdinal<string, string>;
    sizeAccessor?: (d: AdvancedHierarchicalData) => number;
    onNodeClick?: (node: d3.HierarchyCircularNode<AdvancedHierarchicalData>) => void;
}

export interface HierarchicalLayoutSystem {
    // Treemap layout for nested waterfall breakdowns
    createTreemapLayout(data: AdvancedHierarchicalData, config: TreemapConfig): d3.HierarchyRectangularNode<AdvancedHierarchicalData>;
    renderTreemap(
        container: d3.Selection<any, any, any, any>,
        layout: d3.HierarchyRectangularNode<AdvancedHierarchicalData>,
        config: TreemapConfig
    ): void;

    // Partition layout for circular/radial waterfall views
    createPartitionLayout(data: AdvancedHierarchicalData, config: PartitionConfig): d3.HierarchyRectangularNode<AdvancedHierarchicalData>;
    renderPartition(
        container: d3.Selection<any, any, any, any>,
        layout: d3.HierarchyRectangularNode<AdvancedHierarchicalData>,
        config: PartitionConfig
    ): void;

    // Cluster layout for dendogram-style categorization
    createClusterLayout(data: AdvancedHierarchicalData, config: ClusterConfig): d3.HierarchyPointNode<AdvancedHierarchicalData>;
    renderCluster(
        container: d3.Selection<any, any, any, any>,
        layout: d3.HierarchyPointNode<AdvancedHierarchicalData>,
        config: ClusterConfig
    ): void;

    // Pack layout for bubble-based grouped waterfalls
    createPackLayout(data: AdvancedHierarchicalData, config: PackConfig): d3.HierarchyCircularNode<AdvancedHierarchicalData>;
    renderPack(
        container: d3.Selection<any, any, any, any>,
        layout: d3.HierarchyCircularNode<AdvancedHierarchicalData>,
        config: PackConfig
    ): void;

    // Utility functions
    transformWaterfallToHierarchy(waterfallData: any[]): AdvancedHierarchicalData;
    createDrillDownNavigation(data: AdvancedHierarchicalData): any[];
    calculateHierarchicalMetrics(node: d3.HierarchyNode<AdvancedHierarchicalData>): any;
}

// ============================================================================
// HIERARCHICAL LAYOUT SYSTEM IMPLEMENTATION
// ============================================================================

export function createHierarchicalLayoutSystem(): HierarchicalLayoutSystem {
    // A label can occur in several branches, or more than once under one parent.
    // Number equal siblings once per parent so wide trees need only a single scan.
    type Node = d3.HierarchyNode<AdvancedHierarchicalData>;
    const occurrences = new WeakMap<Node, number>();
    function nodeKey(node: Node): string {
        const path = node.ancestors().map(part => {
            if (part.parent && !occurrences.has(part)) {
                const counts = new Map<string, number>();
                for (const sibling of part.parent.children ?? []) {
                    const name = sibling.data.name;
                    const index = counts.get(name) ?? 0;
                    occurrences.set(sibling, index);
                    counts.set(name, index + 1);
                }
            }
            return [part.data.name, occurrences.get(part) ?? 0];
        });
        return JSON.stringify(path);
    }

    function joinNodes<N extends Node>(
        container: d3.Selection<any, any, any, any>,
        tag: "g" | "path" | "rect",
        className: string,
        nodes: N[]
    ) {
        const update = container.selectAll<SVGElement, N>("." + className).data(nodes, nodeKey);
        update.exit().transition().duration(300).attr("opacity", 0).remove();
        const enter = update.enter().append<SVGElement>(tag).attr("class", className);
        // A node can return while its previous exit is still running.
        const merged = enter.merge(update.interrupt().attr("opacity", null)).order();
        return { enter, merged };
    }

    // Parent values already summarize the descendants. Only leaves contribute new weight.
    function weightedHierarchy(data: AdvancedHierarchicalData, weight = (d: AdvancedHierarchicalData) => d.value ?? 0) {
        return d3
            .hierarchy(data)
            .sum(d => (d.children?.length ? 0 : weight(d)))
            .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
    }

    // ========================================================================
    // TREEMAP LAYOUT (d3.treemap)
    // ========================================================================

    function createTreemapLayout(
        data: AdvancedHierarchicalData,
        config: TreemapConfig
    ): d3.HierarchyRectangularNode<AdvancedHierarchicalData> {
        const root = weightedHierarchy(data);

        // Create treemap layout
        const treemap = d3
            .treemap<AdvancedHierarchicalData>()
            .size([config.width, config.height])
            .padding(config.padding)
            .tile(config.tile)
            .round(config.round);

        return treemap(root);
    }

    function renderTreemap(
        container: d3.Selection<any, any, any, any>,
        layout: d3.HierarchyRectangularNode<AdvancedHierarchicalData>,
        config: TreemapConfig
    ): void {
        const colorScale = config.colorScale || d3.scaleOrdinal(d3.schemeCategory10);

        const group = container.selectAll(".treemap-group").data([0]).join("g").attr("class", "treemap-group");
        const { enter: cellsEnter, merged: cellsMerged } = joinNodes(group, "g", "treemap-cell", layout.leaves());

        // Add rectangles
        cellsEnter.append("rect").attr("class", "treemap-rect");

        // Add labels
        cellsEnter.append("text").attr("class", "treemap-label");

        // Add value labels
        cellsEnter.append("text").attr("class", "treemap-value");

        // Update rectangles
        cellsMerged
            .select(".treemap-rect")
            .transition()
            .duration(750)
            .attr("x", d => d.x0)
            .attr("y", d => d.y0)
            .attr("width", d => d.x1 - d.x0)
            .attr("height", d => d.y1 - d.y0)
            .attr("fill", d => colorScale(d.data.category || d.data.name))
            .attr("stroke", "#fff")
            .attr("stroke-width", 1)
            .attr("opacity", 0.8);

        // Update labels
        cellsMerged
            .select(".treemap-label")
            .attr("x", d => (d.x0 + d.x1) / 2)
            .attr("y", d => (d.y0 + d.y1) / 2 - 8)
            .attr("text-anchor", "middle")
            .attr("font-size", d => Math.min(12, (d.x1 - d.x0) / 8))
            .attr("fill", "#333")
            .text(d => d.data.name);

        // Update value labels
        cellsMerged
            .select(".treemap-value")
            .attr("x", d => (d.x0 + d.x1) / 2)
            .attr("y", d => (d.y0 + d.y1) / 2 + 8)
            .attr("text-anchor", "middle")
            .attr("font-size", d => Math.min(10, (d.x1 - d.x0) / 10))
            .attr("fill", "#666")
            .text(d => formatValue(d.value || 0));

        // Add interaction
        cellsMerged
            .style("cursor", "pointer")
            .on("click", (event, d) => {
                if (config.onNodeClick) {
                    config.onNodeClick(d);
                }
            })
            .on("mouseenter", (event, d) => {
                d3.select(event.currentTarget as Element)
                    .select(".treemap-rect")
                    .attr("opacity", 1)
                    .attr("stroke-width", 2);

                if (config.onNodeHover) {
                    config.onNodeHover(d);
                }
            })
            .on("mouseleave", (event, _d) => {
                d3.select(event.currentTarget as Element)
                    .select(".treemap-rect")
                    .attr("opacity", 0.8)
                    .attr("stroke-width", 1);
            });
    }

    // ========================================================================
    // PARTITION LAYOUT (d3.partition)
    // ========================================================================

    function createPartitionLayout(
        data: AdvancedHierarchicalData,
        config: PartitionConfig
    ): d3.HierarchyRectangularNode<AdvancedHierarchicalData> {
        const root = weightedHierarchy(data);
        // Icicles render depth horizontally. Sunbursts use an angle and a radial coordinate.
        const partition = d3
            .partition<AdvancedHierarchicalData>()
            .size(config.type === "icicle" ? [config.height, config.width] : [2 * Math.PI, Math.min(config.width, config.height) / 2]);

        return partition(root);
    }

    function renderPartition(
        container: d3.Selection<any, any, any, any>,
        layout: d3.HierarchyRectangularNode<AdvancedHierarchicalData>,
        config: PartitionConfig
    ): void {
        const colorScale = config.colorScale || d3.scaleOrdinal(d3.schemeCategory10);
        const partitionGroupMerged = container.selectAll(".partition-group").data([0]).join("g").attr("class", "partition-group");

        if (config.type === "sunburst") {
            partitionGroupMerged.selectAll(".partition-rect").remove();
            partitionGroupMerged.attr("transform", `translate(${config.width / 2}, ${config.height / 2})`);
            const maxRadius = Math.min(config.width, config.height) / 2;
            const radius = Math.max(0, Math.min(maxRadius, config.outerRadius ?? maxRadius));
            const innerRadius = Math.max(0, Math.min(radius, config.innerRadius ?? 0));
            renderSunburst(partitionGroupMerged, layout, colorScale, radius, innerRadius, config);
        } else {
            partitionGroupMerged.selectAll(".partition-arc").remove();
            partitionGroupMerged.attr("transform", null);
            renderIcicle(partitionGroupMerged, layout, colorScale, config);
        }
    }

    function renderSunburst(
        container: d3.Selection<any, any, any, any>,
        layout: d3.HierarchyRectangularNode<AdvancedHierarchicalData>,
        colorScale: d3.ScaleOrdinal<string, string>,
        radius: number,
        innerRadius: number,
        config: PartitionConfig
    ): void {
        const radial = d3
            .scaleSqrt()
            .domain([layout.y1, layout.y1 * (layout.height + 1)])
            .range([innerRadius, radius]);
        const arc = d3
            .arc<d3.HierarchyRectangularNode<AdvancedHierarchicalData>>()
            .startAngle(d => d.x0)
            .endAngle(d => d.x1)
            .innerRadius(d => radial(d.y0))
            .outerRadius(d => radial(d.y1));

        const descendants = layout.descendants().filter(d => d.depth > 0);

        const { enter, merged } = joinNodes(container, "path", "partition-arc", descendants);
        enter.attr("stroke", "#fff").attr("stroke-width", 1).style("cursor", "pointer");
        merged
            .attr("fill", d => colorScale(d.data.category || d.data.name))
            .transition()
            .duration(750)
            .attr("d", arc);

        // Add interaction
        merged.on("click", (event, d) => {
            if (config.onNodeClick) {
                config.onNodeClick(d);
            }
        });
    }

    function renderIcicle(
        container: d3.Selection<any, any, any, any>,
        layout: d3.HierarchyRectangularNode<AdvancedHierarchicalData>,
        colorScale: d3.ScaleOrdinal<string, string>,
        config: PartitionConfig
    ): void {
        const descendants = layout.descendants();

        const { enter, merged } = joinNodes(container, "rect", "partition-rect", descendants);
        enter.attr("stroke", "#fff").attr("stroke-width", 1).style("cursor", "pointer");
        merged
            .attr("fill", d => colorScale(d.data.category || d.data.name))
            .transition()
            .duration(750)
            .attr("x", d => d.y0)
            .attr("y", d => d.x0)
            .attr("width", d => d.y1 - d.y0)
            .attr("height", d => d.x1 - d.x0);

        // Add interaction
        merged.on("click", (event, d) => {
            if (config.onNodeClick) {
                config.onNodeClick(d);
            }
        });
    }

    // ========================================================================
    // CLUSTER LAYOUT (d3.cluster)
    // ========================================================================

    function createClusterLayout(data: AdvancedHierarchicalData, config: ClusterConfig): d3.HierarchyPointNode<AdvancedHierarchicalData> {
        // Create hierarchy
        const root = d3.hierarchy(data);

        // Create cluster layout
        const cluster = d3.cluster<AdvancedHierarchicalData>().size([config.width, config.height]).nodeSize(config.nodeSize);

        if (config.separation) {
            cluster.separation(config.separation);
        }

        return cluster(root);
    }

    function renderCluster(
        container: d3.Selection<any, any, any, any>,
        layout: d3.HierarchyPointNode<AdvancedHierarchicalData>,
        config: ClusterConfig
    ): void {
        const group = container.selectAll(".cluster-group").data([0]).join("g").attr("class", "cluster-group");

        const descendants = layout.descendants();
        const links = layout.links();

        // Render links
        group
            .selectAll<SVGPathElement, (typeof links)[number]>(".cluster-link")
            .data(links, d => nodeKey(d.target))
            .join("path")
            .attr("class", "cluster-link")
            .attr("fill", "none")
            .attr("stroke-width", 1)
            .attr("stroke", config.linkColor || "#999")
            .transition()
            .duration(750)
            .attr(
                "d",
                d3
                    .linkHorizontal<d3.HierarchyPointLink<AdvancedHierarchicalData>, d3.HierarchyPointNode<AdvancedHierarchicalData>>()
                    .x(d => d.y || 0)
                    .y(d => d.x || 0)
            );

        // Render nodes
        const { enter: nodeEnter, merged: nodeMerged } = joinNodes(group, "g", "cluster-node", descendants);

        nodeEnter.append("circle").attr("r", 5);

        nodeEnter
            .append("text")
            .attr("dy", 3)
            .attr("x", 8)
            .style("font-size", "12px")
            .text(d => d.data.name);

        nodeMerged.select("circle").attr("fill", config.nodeColor || "#69b3a2");

        // D3 places a fixed-size cluster around (0, 0). A caller-supplied group
        // can position that origin itself. A bare SVG needs room for both sides.
        if (container.node()?.localName === "svg") {
            const [top, bottom] = d3.extent(descendants, d => d.x) as [number, number];
            let right = 0;
            nodeMerged.select<SVGTextElement>("text").each(function (d) {
                const width = this.getComputedTextLength?.() || d.data.name.length * 7;
                right = Math.max(right, d.y + 8 + width);
            });
            const pad = 10;
            const scale = Math.min(1, config.width / (right + 2 * pad), config.height / (bottom - top + 2 * pad));
            const y = config.height / 2 - (scale * (top + bottom)) / 2;
            group.attr("transform", `translate(${scale * pad},${y}) scale(${scale})`);
        }

        nodeMerged
            .transition()
            .duration(750)
            .attr("transform", d => `translate(${d.y},${d.x})`);
    }

    // ========================================================================
    // PACK LAYOUT (d3.pack)
    // ========================================================================

    function createPackLayout(data: AdvancedHierarchicalData, config: PackConfig): d3.HierarchyCircularNode<AdvancedHierarchicalData> {
        const root = weightedHierarchy(data, config.sizeAccessor);

        return packHierarchy(root, [config.width, config.height], config.padding);
    }

    function renderPack(
        container: d3.Selection<any, any, any, any>,
        layout: d3.HierarchyCircularNode<AdvancedHierarchicalData>,
        config: PackConfig
    ): void {
        const colorScale = config.colorScale || d3.scaleOrdinal(d3.schemeCategory10);

        const group = container.selectAll(".pack-group").data([0]).join("g").attr("class", "pack-group");

        const descendants = layout.descendants().filter(d => d.depth > 0);

        const { enter: nodesEnter, merged: nodesMerged } = joinNodes(group, "g", "pack-node", descendants);

        // Add circles
        nodesEnter.append("circle").attr("class", "pack-circle").style("cursor", "pointer");

        // Add labels
        nodesEnter
            .append("text")
            .attr("class", "pack-label")
            .attr("text-anchor", "middle")
            .attr("dy", "0.3em")
            .style("font-size", "10px")
            .style("fill", "#333")
            .style("pointer-events", "none");

        // Update positions and attributes
        nodesMerged
            .transition()
            .duration(750)
            .attr("transform", d => `translate(${d.x},${d.y})`);

        nodesMerged
            .select(".pack-circle")
            .transition()
            .duration(750)
            .attr("r", d => d.r)
            .attr("fill", d => colorScale(d.data.category || d.data.name))
            .attr("stroke", "#fff")
            .attr("stroke-width", 1)
            .attr("opacity", 0.7);

        nodesMerged
            .select(".pack-label")
            .text(d => (d.r > 15 ? d.data.name : ""))
            .attr("font-size", d => Math.min(d.r / 3, 12));

        // Add interaction
        nodesMerged
            .on("click", (event, d) => {
                if (config.onNodeClick) {
                    config.onNodeClick(d);
                }
            })
            .on("mouseenter", (event, _d) => {
                d3.select(event.currentTarget as Element)
                    .select(".pack-circle")
                    .attr("opacity", 1)
                    .attr("stroke-width", 2);
            })
            .on("mouseleave", (event, _d) => {
                d3.select(event.currentTarget as Element)
                    .select(".pack-circle")
                    .attr("opacity", 0.7)
                    .attr("stroke-width", 1);
            });
    }

    // ========================================================================
    // UTILITY FUNCTIONS
    // ========================================================================

    function transformWaterfallToHierarchy(waterfallData: any[]): AdvancedHierarchicalData {
        // Group data by categories if available
        const grouped = d3.group(waterfallData, d => d.category || "Default");

        const children: AdvancedHierarchicalData[] = [];

        for (const [category, items] of grouped) {
            const categoryNode: AdvancedHierarchicalData = {
                name: category,
                value: d3.sum(items, d => Math.abs(extractValue(d))),
                category,
                children: items.map(item => ({
                    name: getLabel(item),
                    value: Math.abs(extractValue(item)),
                    category,
                    metadata: item,
                })),
            };

            children.push(categoryNode);
        }

        return {
            name: "Root",
            children,
            value: d3.sum(children, d => d.value || 0),
        };
    }

    function createDrillDownNavigation(data: AdvancedHierarchicalData): any[] {
        const navigation: any[] = [];

        function traverse(node: AdvancedHierarchicalData, path: string[] = []): void {
            const currentPath = [...path, node.name];

            navigation.push({
                path: currentPath,
                name: node.name,
                value: node.value,
                level: currentPath.length - 1,
                hasChildren: !!(node.children && node.children.length > 0),
            });

            if (node.children) {
                node.children.forEach(child => traverse(child, currentPath));
            }
        }

        traverse(data);
        return navigation;
    }

    function calculateHierarchicalMetrics(node: d3.HierarchyNode<AdvancedHierarchicalData>): any {
        const leaves = node.leaves();
        const totalValue = d3.sum(leaves, leaf => leaf.value ?? leaf.data.value ?? 0);
        return {
            depth: node.depth,
            height: node.height,
            value: node.value,
            leafCount: leaves.length,
            descendants: node.descendants().length,
            ancestors: node.ancestors().length,
            totalValue,
            averageValue: totalValue / leaves.length,
        };
    }

    // Helper functions
    function extractValue(item: any): number {
        if (typeof item === "number") return item;
        if (item.value !== undefined) return item.value;
        if (item.stacks && Array.isArray(item.stacks)) {
            return item.stacks.reduce((sum: number, stack: any) => sum + (stack.value || 0), 0);
        }
        return 0;
    }

    function getLabel(item: any): string {
        if (typeof item === "string") return item;
        if (item.label !== undefined) return item.label;
        if (item.name !== undefined) return item.name;
        return "Unnamed";
    }

    function formatValue(value: number): string {
        if (Math.abs(value) >= 1000000) return `${(value / 1000000).toFixed(1)}M`;
        if (Math.abs(value) >= 1000) return `${(value / 1000).toFixed(1)}K`;
        return value.toFixed(0);
    }

    // ========================================================================
    // RETURN LAYOUT SYSTEM INTERFACE
    // ========================================================================

    return {
        createTreemapLayout,
        renderTreemap,
        createPartitionLayout,
        renderPartition,
        createClusterLayout,
        renderCluster,
        createPackLayout,
        renderPack,
        transformWaterfallToHierarchy,
        createDrillDownNavigation,
        calculateHierarchicalMetrics,
    };
}

// ============================================================================
// SPECIALIZED WATERFALL HIERARCHICAL UTILITIES
// ============================================================================

/**
 * Create hierarchical waterfall breakdown using treemap
 */
export function createWaterfallTreemap(data: any[], container: d3.Selection<any, any, any, any>, width: number, height: number): void {
    const layoutSystem = createHierarchicalLayoutSystem();
    const AdvancedHierarchicalData = layoutSystem.transformWaterfallToHierarchy(data);

    const config: TreemapConfig = {
        width,
        height,
        padding: 2,
        tile: d3.treemapBinary,
        round: true,
        colorScale: d3.scaleOrdinal(d3.schemeSet3),
    };

    const layout = layoutSystem.createTreemapLayout(AdvancedHierarchicalData, config);
    layoutSystem.renderTreemap(container, layout, config);
}

/**
 * Create circular waterfall visualization using partition layout
 */
export function createWaterfallSunburst(data: any[], container: d3.Selection<any, any, any, any>, width: number, height: number): void {
    const layoutSystem = createHierarchicalLayoutSystem();
    const AdvancedHierarchicalData = layoutSystem.transformWaterfallToHierarchy(data);

    const config: PartitionConfig = {
        width,
        height,
        innerRadius: 40,
        type: "sunburst",
        colorScale: d3.scaleOrdinal(d3.schemeCategory10),
    };

    const layout = layoutSystem.createPartitionLayout(AdvancedHierarchicalData, config);
    layoutSystem.renderPartition(container, layout, config);
}

/**
 * Create bubble chart waterfall using pack layout
 */
export function createWaterfallBubbles(data: any[], container: d3.Selection<any, any, any, any>, width: number, height: number): void {
    const layoutSystem = createHierarchicalLayoutSystem();
    const AdvancedHierarchicalData = layoutSystem.transformWaterfallToHierarchy(data);

    const config: PackConfig = {
        width,
        height,
        padding: 3,
        colorScale: d3.scaleOrdinal(d3.schemePastel1),
        sizeAccessor: d => Math.abs(d.value || 0),
    };

    const layout = layoutSystem.createPackLayout(AdvancedHierarchicalData, config);
    layoutSystem.renderPack(container, layout, config);
}
