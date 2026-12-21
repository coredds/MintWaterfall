import { timeFormat } from "d3";

/** Date-only strings describe a local calendar day. Timestamps retain their instant. */
export function parsePeriodDate(value: unknown): Date {
    if (value instanceof Date && Number.isFinite(value.getTime())) return value;
    if (typeof value === "string" || typeof value === "number") {
        const dateOnly = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
        const date = new Date(dateOnly ? `${value}T00:00:00` : value);
        // Reject dates that the Date constructor rolls into the following month.
        if (Number.isFinite(date.getTime()) && (!dateOnly || timeFormat("%Y-%m-%d")(date) === value)) return date;
    }
    throw new Error(`Invalid date: ${String(value)}`);
}
