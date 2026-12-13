import { describe, expect, it } from "bun:test";
import { REPO_TINTS, repoTintFor } from "./repoTint";

describe("REPO_TINTS", () => {
	it("keeps clear of the hues state already uses", () => {
		// --success 148, --warning 86, --destructive 27. Within 30 degrees of
		// one of those, a frame starts reading as a state.
		const reserved = [148, 86, 27];
		const hues = REPO_TINTS.map((tint) => {
			const found = tint.line.match(/oklch\([\d.]+ [\d.]+ ([\d.]+)\)/);
			if (found?.[1] === undefined) throw new Error(`no hue in ${tint.line}`);
			return Number(found[1]);
		});
		for (const hue of hues) {
			for (const taken of reserved) {
				const apart = Math.abs(hue - taken);
				expect(Math.min(apart, 360 - apart)).toBeGreaterThan(30);
			}
		}
	});

	it("gives every colour a frame and a fill, and no two the same", () => {
		const lines = new Set(REPO_TINTS.map((tint) => tint.line));
		expect(lines.size).toBe(REPO_TINTS.length);
		for (const tint of REPO_TINTS) {
			expect(tint.soft.startsWith("oklch(")).toBe(true);
			expect(tint.soft).not.toBe(tint.line);
		}
	});
});

describe("repoTintFor", () => {
	it("answers the same colour for the same repository, every time", () => {
		const once = repoTintFor("project-kintsuba");
		const again = repoTintFor("project-kintsuba");
		expect(once).toEqual(again);
		expect(once).not.toBeNull();
	});

	it("claims nothing for a tile with no repository behind it", () => {
		expect(repoTintFor(null)).toBeNull();
		expect(repoTintFor("")).toBeNull();
	});

	it("spreads a handful of repositories over the whole palette", () => {
		// Not a promise that any two differ — five colours cannot keep more
		// than five apart. What is checked is that the hash uses the palette
		// instead of landing everything on one colour.
		const keys = Array.from({ length: 40 }, (_, at) => `project-${at}`);
		const used = new Set(keys.map((key) => repoTintFor(key)?.line));
		expect(used.size).toBe(REPO_TINTS.length);
	});
});
