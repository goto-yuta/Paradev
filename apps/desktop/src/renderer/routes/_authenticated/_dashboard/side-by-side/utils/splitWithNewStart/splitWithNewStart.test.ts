import { describe, expect, it } from "bun:test";
import { type SplitCandidate, splitWithNewStart } from "./splitWithNewStart";

function workspace(
	id: string,
	overrides: Partial<SplitCandidate> = {},
): SplitCandidate {
	return { id, archivedAt: null, touchedAt: 0, ...overrides };
}

describe("splitWithNewStart", () => {
	it("keeps the workspace you are in and opens an empty half", () => {
		expect(splitWithNewStart("ws-1", [workspace("ws-2")])).toEqual([
			"ws-1",
			null,
		]);
	});

	it("falls back to the workspace you touched last", () => {
		expect(
			splitWithNewStart(null, [
				workspace("old", { touchedAt: 10 }),
				workspace("new", { touchedAt: 20 }),
			]),
		).toEqual(["new", null]);
	});

	it("skips archived workspaces", () => {
		expect(
			splitWithNewStart(null, [
				workspace("archived", { touchedAt: 30, archivedAt: 1 }),
				workspace("live", { touchedAt: 20 }),
			]),
		).toEqual(["live", null]);
	});

	it("opens two empty halves when there is nothing to show", () => {
		expect(splitWithNewStart(null, [])).toEqual([null, null]);
	});
});
