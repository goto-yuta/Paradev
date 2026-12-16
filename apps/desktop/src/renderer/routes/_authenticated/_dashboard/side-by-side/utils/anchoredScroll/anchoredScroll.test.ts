import { describe, expect, it } from "bun:test";
import { anchoredScroll } from "./anchoredScroll";

describe("anchoredScroll", () => {
	it("keeps the board pixel under the pointer under the pointer", () => {
		const from = 1;
		const to = 2;
		const scroll = 300;
		const at = 400;
		// The board pixel being pointed at, before and after.
		const before = (scroll + at) / from;
		const after = (anchoredScroll({ from, to, scroll, at }) + at) / to;
		expect(after).toBeCloseTo(before, 6);
	});

	it("scales the scroll when the near edge is the anchor", () => {
		expect(anchoredScroll({ from: 1, to: 0.5, scroll: 600, at: 0 })).toBe(300);
	});

	it("stays put when the size does not change", () => {
		expect(anchoredScroll({ from: 0.8, to: 0.8, scroll: 120, at: 55 })).toBe(
			120,
		);
	});

	it("comes back to where it started, in and then out", () => {
		const there = anchoredScroll({ from: 1, to: 1.2, scroll: 240, at: 310 });
		expect(
			anchoredScroll({ from: 1.2, to: 1, scroll: there, at: 310 }),
		).toBeCloseTo(240, 6);
	});

	it("can ask for a scroll the board has no room for, and says so plainly", () => {
		// Drawn much smaller while the pointer is far from the near edge, the
		// board would have to come back past zero to keep that point still.
		// The caller hands the number to the element, which clamps it, so the
		// pointer stops being the anchor rather than the board going missing.
		expect(anchoredScroll({ from: 1, to: 0.25, scroll: 0, at: 100 })).toBe(
			-75,
		);
	});
});
