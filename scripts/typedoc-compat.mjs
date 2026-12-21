// TypeDoc 0.28 calls matchOne for each alternative during directory traversal.
// Minimatch 11 checks all alternatives in match(), including partial paths.
// Remove this preload once TypeDoc supports minimatch 11.
const { Minimatch } = await import(import.meta.resolve("minimatch", import.meta.resolve("typedoc")));
if (!Minimatch.prototype.matchOne) {
    Minimatch.prototype.matchOne = function (parts, _row, partial) {
        return this.match(parts.join("/"), partial);
    };
}
