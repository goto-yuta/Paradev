import { describe, expect, test } from "bun:test";
import { tileWidthKey, withTilePlaceKeys } from "./tileWidthKeys";

describe("tileWidthKey", () => {
	test("a tile showing a project is remembered by that project", () => {
		expect(tileWidthKey({ projectId: "abc", index: 0 })).toBe("project:abc");
	});

	test("the same project in another place answers to the same key", () => {
		expect(tileWidthKey({ projectId: "abc", index: 3 })).toBe(
			tileWidthKey({ projectId: "abc", index: 0 }),
		);
	});

	test("an empty tile is remembered by its place", () => {
		expect(tileWidthKey({ projectId: null, index: 2 })).toBe("tile:2");
	});

	test("a place and a project can never collide", () => {
		expect(tileWidthKey({ projectId: "2", index: 9 })).not.toBe(
			tileWidthKey({ projectId: null, index: 2 }),
		);
	});
});

describe("withTilePlaceKeys", () => {
	test("widths saved as bare numbers are read as places", () => {
		expect(withTilePlaceKeys({ "0": 700, "1": 520 })).toEqual({
			"tile:0": 700,
			"tile:1": 520,
		});
	});

	test("keys that already say what they are are left alone", () => {
		expect(withTilePlaceKeys({ "project:abc": 640, "tile:1": 520 })).toEqual({
			"project:abc": 640,
			"tile:1": 520,
		});
	});

	test("nothing saved stays nothing", () => {
		expect(withTilePlaceKeys({})).toEqual({});
	});
});
