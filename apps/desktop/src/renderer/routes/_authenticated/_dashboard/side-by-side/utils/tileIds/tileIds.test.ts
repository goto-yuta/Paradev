import { describe, expect, it } from "bun:test";
import {
	MAX_TILES,
	parseTileIds,
	serializeTileIds,
	withTileAdded,
	withTileAddedAfter,
	withTileAt,
	withTileRemoved,
} from "./tileIds";

describe("parseTileIds", () => {
	it("reads a comma-separated list", () => {
		expect(parseTileIds("a,b,c")).toEqual(["a", "b", "c"]);
	});

	it("keeps an empty slot as a held place", () => {
		expect(parseTileIds("a,,c")).toEqual(["a", null, "c"]);
	});

	it("answers nothing for a missing or empty param", () => {
		expect(parseTileIds(undefined)).toEqual([]);
		expect(parseTileIds("")).toEqual([]);
	});

	it("stops at the maximum", () => {
		const many = Array.from({ length: MAX_TILES + 4 }, (_, i) => `w${i}`);
		expect(parseTileIds(many.join(","))).toHaveLength(MAX_TILES);
	});
});

describe("serializeTileIds", () => {
	it("round-trips an empty slot", () => {
		expect(parseTileIds(serializeTileIds(["a", null, "c"]))).toEqual([
			"a",
			null,
			"c",
		]);
	});
});

describe("withTileAt", () => {
	it("replaces one tile and leaves the rest", () => {
		expect(withTileAt(["a", "b"], 1, "c")).toEqual(["a", "c"]);
	});

	it("empties a tile without shortening the row", () => {
		expect(withTileAt(["a", "b"], 1, null)).toEqual(["a", null]);
	});
});

describe("withTileRemoved", () => {
	it("drops the tile", () => {
		expect(withTileRemoved(["a", "b", "c"], 1)).toEqual(["a", "c"]);
	});
});

describe("withTileAddedAfter", () => {
	it("opens an empty tile right after the one you asked from", () => {
		expect(withTileAddedAfter(["a", "b", "c"], 0)).toEqual([
			"a",
			null,
			"b",
			"c",
		]);
	});
});

describe("withTileAdded", () => {
	it("adds an empty tile at the end", () => {
		expect(withTileAdded(["a"])).toEqual(["a", null]);
	});

	it("refuses to go past the maximum", () => {
		const full = Array.from({ length: MAX_TILES }, (_, i) => `w${i}`);
		expect(withTileAdded(full)).toHaveLength(MAX_TILES);
	});
});
