import { describe, expect, test } from "bun:test";
import {
	boardExtent,
	defaultFrame,
	MIN_TILE_HEIGHT,
	MIN_TILE_WIDTH,
	movedFrame,
	resizedFrame,
	stretchedFrame,
	TILE_GAP,
} from "./tileFrames";

const box = { boxWidth: 1600, boxHeight: 900, perRow: 2 };

describe("defaultFrame", () => {
	test("lays the first tiles across, then wraps", () => {
		const first = defaultFrame({ index: 0, ...box });
		const second = defaultFrame({ index: 1, ...box });
		const third = defaultFrame({ index: 2, ...box });
		expect(second.y).toBe(first.y);
		expect(second.x).toBe(first.x + first.width + TILE_GAP);
		expect(third.x).toBe(first.x);
		expect(third.y).toBe(first.y + first.height + TILE_GAP);
	});

	test("the row fits the window, air included", () => {
		const first = defaultFrame({ index: 0, ...box });
		const second = defaultFrame({ index: 1, ...box });
		expect(second.x + second.width + TILE_GAP).toBeLessThanOrEqual(
			box.boxWidth,
		);
		expect(first.x).toBe(TILE_GAP);
	});

	test("a window too narrow to share still gives a workable tile", () => {
		const frame = defaultFrame({
			index: 0,
			perRow: 2,
			boxWidth: 600,
			boxHeight: 200,
		});
		expect(frame.width).toBe(MIN_TILE_WIDTH);
		expect(frame.height).toBe(MIN_TILE_HEIGHT);
	});
});

describe("movedFrame", () => {
	test("moves by the drag", () => {
		expect(
			movedFrame({ x: 10, y: 20, width: 600, height: 400 }, { x: 5, y: -8 }),
		).toEqual({ x: 15, y: 12, width: 600, height: 400 });
	});

	test("stops at the board's corner", () => {
		expect(
			movedFrame({ x: 10, y: 20, width: 600, height: 400 }, { x: -50, y: -90 }),
		).toEqual({ x: 0, y: 0, width: 600, height: 400 });
	});
});

describe("resizedFrame", () => {
	const frame = { x: 0, y: 0, width: 600, height: 400 };

	test("the right edge changes the width alone", () => {
		expect(resizedFrame(frame, { x: 40, y: 99 }, "right")).toEqual({
			...frame,
			width: 640,
		});
	});

	test("the bottom edge changes the height alone", () => {
		expect(resizedFrame(frame, { x: 99, y: 40 }, "bottom")).toEqual({
			...frame,
			height: 440,
		});
	});

	test("the corner changes both", () => {
		expect(resizedFrame(frame, { x: 40, y: 40 }, "corner")).toEqual({
			...frame,
			width: 640,
			height: 440,
		});
	});

	test("never smaller than a tile can be worked in", () => {
		expect(resizedFrame(frame, { x: -999, y: -999 }, "corner")).toEqual({
			...frame,
			width: MIN_TILE_WIDTH,
			height: MIN_TILE_HEIGHT,
		});
	});
});

describe("stretchedFrame", () => {
	test("grows both sides by the step", () => {
		expect(
			stretchedFrame({ x: 1, y: 2, width: 600, height: 400 }, 120),
		).toEqual({ x: 1, y: 2, width: 720, height: 520 });
	});

	test("shrinking stops at the floor", () => {
		expect(
			stretchedFrame({ x: 0, y: 0, width: 560, height: 360 }, -999),
		).toEqual({ x: 0, y: 0, width: MIN_TILE_WIDTH, height: MIN_TILE_HEIGHT });
	});
});

describe("boardExtent", () => {
	test("reaches past the furthest tile, with air", () => {
		expect(
			boardExtent([
				{ x: 0, y: 0, width: 600, height: 400 },
				{ x: 700, y: 500, width: 600, height: 400 },
			]),
		).toEqual({ width: 1300 + TILE_GAP, height: 900 + TILE_GAP });
	});

	test("an empty board is just the air", () => {
		expect(boardExtent([])).toEqual({ width: TILE_GAP, height: TILE_GAP });
	});
});
