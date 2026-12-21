// Verifies the published package works for consumers:
// npm pack → install into a clean temp project → type-check (nodenext + bundler) → load via ESM and CJS.
// Run after `npm run build`. Usage: node scripts/check-package.mjs
import { execFileSync, execSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, rmSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const dir = mkdtempSync(join(tmpdir(), "mintwaterfall-pkg-"));
const run = (cmd, cwd = dir) => execSync(cmd, { cwd, stdio: ["ignore", "pipe", "pipe"], encoding: "utf8" });
const runNode = (...args) => execFileSync(process.execPath, args, { cwd: dir, stdio: ["ignore", "pipe", "pipe"], encoding: "utf8" });

let failed = false;
const check = (name, fn) => {
    try {
        fn();
        console.log(`  ok   ${name}`);
    } catch (error) {
        failed = true;
        const output = String(error.stdout || "") + String(error.stderr || "") || error.message;
        console.log(`  FAIL ${name}\n${output.split("\n").slice(0, 30).join("\n")}`);
    }
};

try {
    console.log(`Checking package with Node ${process.version} in ${dir}`);
    run(`npm pack --pack-destination "${dir}"`, root);
    const tarball = readdirSync(dir).find(f => f.endsWith(".tgz"));
    writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "consumer", private: true, type: "module" }));
    run(`npm install --no-audit --no-fund "${join(dir, tarball)}" d3@7 @types/d3@7 typescript@5`);
    const { version } = JSON.parse(readFileSync(join(dir, "node_modules", "mintwaterfall", "package.json"), "utf8"));

    writeFileSync(
        join(dir, "consumer.ts"),
        [
            'import { waterfallChart, themes, createStatisticalSystem, version, type ChartData, type VarianceAnalysis } from "mintwaterfall";',
            'import { createHierarchicalLayout, createZoomSystem, createVirtualWaterfallRenderer, type VirtualScrollConfig } from "mintwaterfall/experimental";',
            'const data: ChartData[] = [{ label: "A", stacks: [{ value: 1 }] }, { label: "S", subtotal: true }];',
            'const chart = waterfallChart().width(400).showTotal(true).on("barClick", (_e, d) => console.log(d));',
            "const width: number = chart.width();",
            "const background: string = themes.dark.background;",
            `const packageVersion: ${JSON.stringify(version)} = version;`,
            "const analysis: VarianceAnalysis = createStatisticalSystem().analyzeVariance([]);",
            "const probability: number | null = analysis.pValue;",
            "const config: VirtualScrollConfig = { containerHeight: 240, itemHeight: 24, overscan: 1, threshold: 100 };",
            "const virtual = createVirtualWaterfallRenderer(document.body, config);",
            "virtual.render(data);",
            "virtual.scrollTo(0);",
            "virtual.destroy();",
            "export { chart, width, background, data, createStatisticalSystem, createHierarchicalLayout, createZoomSystem };",
        ].join("\n")
    );

    function typecheck(module, resolution) {
        runNode(
            join("node_modules", "typescript", "bin", "tsc"),
            "--noEmit",
            "--strict",
            "--target",
            "es2022",
            "--lib",
            "es2022,dom",
            "--module",
            module,
            "--moduleResolution",
            resolution,
            "consumer.ts"
        );
    }
    check("types resolve (moduleResolution nodenext)", () => typecheck("nodenext", "nodenext"));
    check("types resolve (moduleResolution bundler)", () => typecheck("esnext", "bundler"));

    // Run a real operation from each entry point, including the external D3 dependency.
    const verify = `
        const expectedVersion = ${JSON.stringify(version)};
        if (main.version !== expectedVersion) throw new Error("Expected " + expectedVersion + ", loaded " + main.version);
        if (typeof main.waterfallChart !== "function" || typeof extra.createZoomSystem !== "function" ||
            typeof extra.createVirtualWaterfallRenderer !== "function") throw new Error("Missing public exports");
        const summary = main.createStatisticalSystem().calculateSummary([1, 2, 3]);
        const index = extra.createAdvancedPerformanceSystem().createSpatialIndex();
        index.add({ x: 0, y: 0, data: "sample", index: 0 });
        if (summary.mean !== 2 || index.findNearest(0, 0)?.data !== "sample") throw new Error("Unexpected consumer result");
    `;
    check("ESM imports (both entry points)", () =>
        runNode(
            "--input-type=module",
            "-e",
            `
        import * as main from "mintwaterfall";
        import * as extra from "mintwaterfall/experimental";
        ${verify}
    `
        )
    );
    check("CommonJS dynamic import (both entry points)", () =>
        runNode(
            "--input-type=commonjs",
            "-e",
            `
        Promise.all([import("mintwaterfall"), import("mintwaterfall/experimental")]).then(([main, extra]) => {
            ${verify}
        }).catch(error => { console.error(error); process.exitCode = 1; });
    `
        )
    );
    if (process.features.require_module) {
        check("CommonJS require (both entry points)", () =>
            runNode(
                "--input-type=commonjs",
                "-e",
                `
            const main = require("mintwaterfall");
            const extra = require("mintwaterfall/experimental");
            ${verify}
        `
            )
        );
    } else {
        // D3 v7 is ESM-only. Older Node versions can resolve both CJS files but must load via import().
        check("CommonJS entry files resolve", () =>
            runNode("--input-type=commonjs", "-e", 'require.resolve("mintwaterfall"); require.resolve("mintwaterfall/experimental");')
        );
        console.log("  Synchronous require of D3 is unavailable on this runtime. Use dynamic import().");
    }
} finally {
    rmSync(dir, { recursive: true, force: true });
}

if (failed) {
    console.error("Package check failed.");
    process.exit(1);
}
console.log("Package check passed.");
