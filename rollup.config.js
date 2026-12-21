import resolve from "@rollup/plugin-node-resolve";
import terser from "@rollup/plugin-terser";
import typescript from "@rollup/plugin-typescript";
import cleanup from "rollup-plugin-cleanup";
import { readFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));

const banner = `/*!
 * MintWaterfall v${pkg.version}
 * D3.js-compatible waterfall chart component
 * (c) 2024-2026 David Duarte
 * Released under the MIT License
 */`;

const external = id => {
  return id === "d3" || id.startsWith("d3-");
};
// Source imports only from "d3"; subpackage globals are a safety net for UMD builds.
const globals = id => (id === "d3" || id.startsWith("d3-") ? "d3" : undefined);

const plugins = [
  resolve({
    preferBuiltins: false,
    browser: true,
  }),
  typescript({
    tsconfig: "./tsconfig.json",
    exclude: ["**/*.test.ts", "**/*.test.js", "tests/**/*"],
    compilerOptions: {
      declaration: false,
      declarationMap: false,
      sourceMap: false,
    },
  }),
  cleanup({
    // The TypeScript plugin emits JavaScript under the original .ts module IDs.
    extensions: ["js", "jsx", "mjs", "ts"],
    comments: "none",
  }),
];

// Compile each entry once. Only the browser outputs marked .min.js need Terser.
const minify = () => terser({ output: { comments: /^!/ } });
const umd = { format: "umd", name: "MintWaterfall", globals, banner, exports: "named" };

export default [
  {
    input: "src/index.ts",
    external,
    plugins,
    output: [
      { file: "dist/mintwaterfall.esm.js", format: "es", banner },
      { file: "dist/mintwaterfall.cjs", format: "cjs", banner, exports: "named" },
      { ...umd, file: "dist/mintwaterfall.umd.js" },
      { ...umd, file: "dist/mintwaterfall.min.js", plugins: [minify()] },
    ],
  },
  {
    input: "src/experimental.ts",
    external,
    plugins,
    output: [
      { file: "dist/experimental.esm.js", format: "es", banner },
      { file: "dist/experimental.cjs", format: "cjs", banner, exports: "named" },
      {
        ...umd,
        file: "dist/mintwaterfall-experimental.min.js",
        name: "MintWaterfallExperimental",
        plugins: [minify()],
      },
    ],
  },
];
