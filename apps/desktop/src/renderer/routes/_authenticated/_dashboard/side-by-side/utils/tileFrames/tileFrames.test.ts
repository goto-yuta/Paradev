import { describe, expect, test } from "bun:test";
import {
	boardExtent,
	cappedFrame,
	clearedFrame,
	defaultFrame,
	MIN_TILE_HEIGHT,
	MIN_TILE_WIDTH,
	movedFrame,
	overlapsAny,
	resizedFrame,
	stretchedFrame,
	TILE_GAP,
	untangledFrames,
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

describe("clearedFrame", () => {
	const standing = { x: 600, y: 0, width: 600, height: 400 };

	test("a tile with the board to itself stays where it was put", () => {
		const frame = { x: 10, y: 10, width: 400, height: 300 };
		expect(clearedFrame(frame, [standing])).toEqual(frame);
	});

	test("slides out the short way when it lands on a neighbour", () => {
		// Mostly to the left of the neighbour: it settles on its left side.
		const frame = { x: 500, y: 0, width: 400, height: 400 };
		const placed = clearedFrame(frame, [standing]);
		expect(overlapsAny(placed, [standing])).toBe(false);
		expect(placed.y).toBe(0);
		expect(placed.x + placed.width + TILE_GAP).toBeLessThanOrEqual(standing.x);
	});

	test("never walks off the board", () => {
		const frame = { x: 0, y: 0, width: 600, height: 400 };
		const placed = clearedFrame(frame, [
			{ x: 0, y: 0, width: 600, height: 400 },
		]);
		expect(placed.x).toBeGreaterThanOrEqual(0);
		expect(placed.y).toBeGreaterThanOrEqual(0);
		expect(overlapsAny(placed, [{ x: 0, y: 0, width: 600, height: 400 }])).toBe(
			false,
		);
	});

	test("clears a second neighbour it slid into", () => {
		const others = [
			{ x: 600, y: 0, width: 600, height: 400 },
			{ x: 0, y: 0, width: 300, height: 400 },
		];
		const placed = clearedFrame(
			{ x: 450, y: 0, width: 400, height: 400 },
			others,
		);
		expect(overlapsAny(placed, others)).toBe(false);
	});
});

describe("cappedFrame", () => {
	test("growing stops at the neighbour on the right", () => {
		const frame = { x: 0, y: 0, width: 900, height: 400 };
		const capped = cappedFrame(frame, [
			{ x: 700, y: 0, width: 600, height: 400 },
		]);
		expect(capped.width).toBe(700 - TILE_GAP);
		expect(capped.x).toBe(0);
	});

	test("growing stops at the neighbour below", () => {
		const frame = { x: 0, y: 0, width: 600, height: 900 };
		const capped = cappedFrame(frame, [
			{ x: 0, y: 700, width: 600, height: 400 },
		]);
		expect(capped.height).toBe(700 - TILE_GAP);
	});

	test("a neighbour that is not in the way changes nothing", () => {
		const frame = { x: 0, y: 0, width: 600, height: 400 };
		expect(
			cappedFrame(frame, [{ x: 2000, y: 2000, width: 600, height: 400 }]),
		).toEqual(frame);
	});

	test("never caps below a workable tile", () => {
		const frame = { x: 0, y: 0, width: 600, height: 400 };
		const capped = cappedFrame(frame, [
			{ x: 100, y: 100, width: 600, height: 400 },
		]);
		expect(capped.width).toBeGreaterThanOrEqual(MIN_TILE_WIDTH);
		expect(capped.height).toBeGreaterThanOrEqual(MIN_TILE_HEIGHT);
	});
});

describe("untangledFrames", () => {
	test("a board that is already clear is left alone", () => {
		const board = [
			{ x: 0, y: 0, width: 600, height: 400 },
			{ x: 700, y: 0, width: 600, height: 400 },
		];
		expect(untangledFrames(board)).toEqual(board);
	});

	test("the first tile never moves", () => {
		const board = [
			{ x: 10, y: 10, width: 600, height: 400 },
			{ x: 20, y: 20, width: 600, height: 400 },
		];
		expect(untangledFrames(board)[0]).toEqual(board[0] as never);
	});

	test("every tile ends up clear of the others", () => {
		const board = [
			{ x: 0, y: 0, width: 600, height: 400 },
			{ x: 100, y: 50, width: 600, height: 400 },
			{ x: 200, y: 100, width: 600, height: 400 },
		];
		const settled = untangledFrames(board);
		for (let at = 0; at < settled.length; at += 1) {
			const rest = settled.filter((_frame, other) => other !== at);
			expect(overlapsAny(settled[at] as never, rest)).toBe(false);
		}
	});

	test("the same board settles the same way twice", () => {
		const board = [
			{ x: 0, y: 0, width: 600, height: 400 },
			{ x: 60, y: 30, width: 600, height: 400 },
		];
		expect(untangledFrames(board)).toEqual(untangledFrames(board));
		expect(untangledFrames(untangledFrames(board))).toEqual(
			untangledFrames(board),
		);
	});
});
