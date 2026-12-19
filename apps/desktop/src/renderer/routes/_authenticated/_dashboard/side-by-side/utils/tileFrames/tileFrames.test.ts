import { describe, expect, test } from "bun:test";
import {
	BOARD_MARGIN,
	boardExtent,
	cappedFrame,
	clearedFrame,
	defaultFrame,
	MIN_TILE_HEIGHT,
	MIN_TILE_WIDTH,
	movedFrame,
	OPEN_TIDY_REACH,
	overlapsAny,
	resizedFrame,
	snappedFrame,
	snappedSize,
	stretchedFrame,
	tidiedFrames,
	untangledFrames,
} from "./tileFrames";

const box = { boxWidth: 1600, boxHeight: 900, perRow: 2 };

describe("defaultFrame", () => {
	test("lays the first tiles across edge to edge, then wraps", () => {
		const first = defaultFrame({ index: 0, ...box });
		const second = defaultFrame({ index: 1, ...box });
		const third = defaultFrame({ index: 2, ...box });
		expect(second.y).toBe(first.y);
		expect(second.x).toBe(first.x + first.width);
		expect(third.x).toBe(first.x);
		expect(third.y).toBe(first.y + first.height);
	});

	test("the row fits the window, margin included", () => {
		const first = defaultFrame({ index: 0, ...box });
		const second = defaultFrame({ index: 1, ...box });
		expect(second.x + second.width + BOARD_MARGIN).toBeLessThanOrEqual(
			box.boxWidth,
		);
		expect(first.x).toBe(BOARD_MARGIN);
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
		).toEqual({ width: 1300 + BOARD_MARGIN, height: 900 + BOARD_MARGIN });
	});

	test("an empty board is just the air", () => {
		expect(boardExtent([])).toEqual({
			width: BOARD_MARGIN,
			height: BOARD_MARGIN,
		});
	});
});

describe("overlapsAny", () => {
	test("sharing an edge is not sitting on top", () => {
		const standing = { x: 600, y: 0, width: 600, height: 400 };
		expect(
			overlapsAny({ x: 0, y: 0, width: 600, height: 400 }, [standing]),
		).toBe(false);
		expect(
			overlapsAny({ x: 0, y: 0, width: 601, height: 400 }, [standing]),
		).toBe(true);
	});
});

describe("snappedFrame", () => {
	const standing = { x: 600, y: 100, width: 600, height: 400 };

	test("a tile carried near the right edge lands on it", () => {
		const snapped = snappedFrame({ x: 1195, y: 100, width: 600, height: 400 }, [
			standing,
		]);
		expect(snapped.x).toBe(standing.x + standing.width);
	});

	test("the tops line up on their own", () => {
		const snapped = snappedFrame({ x: 1200, y: 106, width: 600, height: 400 }, [
			standing,
		]);
		expect(snapped.y).toBe(standing.y);
	});

	test("an edge further off than the reach is not pulled", () => {
		const frame = { x: 1260, y: 100, width: 600, height: 400 };
		expect(snappedFrame(frame, [standing])).toEqual(frame);
	});

	test("a board with nothing else on it pulls nowhere", () => {
		const frame = { x: 3, y: 5, width: 600, height: 400 };
		expect(snappedFrame(frame, [])).toEqual(frame);
	});

	test("never pulled off the board", () => {
		const snapped = snappedFrame({ x: 4, y: 0, width: 600, height: 400 }, [
			{ x: 0, y: 0, width: 600, height: 400 },
		]);
		expect(snapped.x).toBeGreaterThanOrEqual(0);
	});
});

describe("snappedSize", () => {
	const standing = { x: 700, y: 0, width: 600, height: 400 };

	test("the right edge lands on the neighbour it stops near", () => {
		const snapped = snappedSize(
			{ x: 0, y: 0, width: 694, height: 400 },
			[standing],
			"right",
		);
		expect(snapped.width).toBe(700);
	});

	test("the bottom edge lands on the tile below", () => {
		const snapped = snappedSize(
			{ x: 0, y: 0, width: 600, height: 494 },
			[{ x: 0, y: 500, width: 600, height: 400 }],
			"bottom",
		);
		expect(snapped.height).toBe(500);
	});

	test("a size further off than the reach is left as dragged", () => {
		const frame = { x: 0, y: 0, width: 660, height: 400 };
		expect(snappedSize(frame, [standing], "right")).toEqual(frame);
	});

	test("the edge that is not being dragged is left alone", () => {
		const snapped = snappedSize(
			{ x: 0, y: 0, width: 694, height: 394 },
			[standing],
			"bottom",
		);
		expect(snapped.width).toBe(694);
		expect(snapped.height).toBe(400);
	});

	test("never snapped below a workable tile", () => {
		const snapped = snappedSize(
			{ x: 0, y: 0, width: MIN_TILE_WIDTH, height: 400 },
			[{ x: 515, y: 0, width: 600, height: 400 }],
			"right",
		);
		expect(snapped.width).toBeGreaterThanOrEqual(MIN_TILE_WIDTH);
	});
});

describe("clearedFrame", () => {
	const standing = { x: 600, y: 0, width: 600, height: 400 };

	test("a tile with the board to itself stays where it was put", () => {
		const frame = { x: 10, y: 10, width: 400, height: 300 };
		expect(clearedFrame(frame, [standing])).toEqual(frame);
	});

	test("slides out the short way and comes to rest against it", () => {
		// Mostly to the left of the neighbour: it settles on its left side.
		const frame = { x: 500, y: 0, width: 400, height: 400 };
		const placed = clearedFrame(frame, [standing]);
		expect(overlapsAny(placed, [standing])).toBe(false);
		expect(placed.y).toBe(0);
		expect(placed.x + placed.width).toBe(standing.x);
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
		expect(capped.width).toBe(700);
		expect(capped.x).toBe(0);
	});

	test("growing stops at the neighbour below", () => {
		const frame = { x: 0, y: 0, width: 600, height: 900 };
		const capped = cappedFrame(frame, [
			{ x: 0, y: 700, width: 600, height: 400 },
		]);
		expect(capped.height).toBe(700);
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
	test("the air a board was saved with is closed up", () => {
		const board = [
			{ x: 0, y: 0, width: 600, height: 400 },
			{ x: 616, y: 0, width: 600, height: 400 },
		];
		expect(untangledFrames(board)[1]?.x).toBe(600);
	});

	test("a gap wider than the reach is left as it was put", () => {
		const board = [
			{ x: 0, y: 0, width: 600, height: 400 },
			{ x: 600 + OPEN_TIDY_REACH + 1, y: 0, width: 600, height: 400 },
		];
		expect(untangledFrames(board)).toEqual(board);
	});

	test("a board that is already clear is left alone", () => {
		const board = [
			{ x: 0, y: 0, width: 600, height: 400 },
			{ x: 600, y: 0, width: 600, height: 400 },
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

describe("tidiedFrames", () => {
	const window = 1300;

	test("a scattered board comes back to the corner, in rows", () => {
		const board = [
			{ x: 900, y: 40, width: 600, height: 400 },
			{ x: 20, y: 30, width: 600, height: 400 },
		];
		expect(tidiedFrames(board, window)).toEqual([
			{ x: BOARD_MARGIN + 600, y: BOARD_MARGIN, width: 600, height: 400 },
			{ x: BOARD_MARGIN, y: BOARD_MARGIN, width: 600, height: 400 },
		]);
	});

	test("the row wraps when the window is used up", () => {
		const board = [
			{ x: 0, y: 0, width: 600, height: 400 },
			{ x: 600, y: 0, width: 600, height: 400 },
			{ x: 1200, y: 0, width: 600, height: 300 },
		];
		const tidied = tidiedFrames(board, window);
		expect(tidied[2]).toEqual({
			x: BOARD_MARGIN,
			y: BOARD_MARGIN + 400,
			width: 600,
			height: 300,
		});
	});

	test("the row below starts under the tallest tile above it", () => {
		const board = [
			{ x: 0, y: 0, width: 600, height: 900 },
			{ x: 600, y: 0, width: 600, height: 400 },
			{ x: 0, y: 1000, width: 600, height: 400 },
		];
		expect(tidiedFrames(board, window)[2]?.y).toBe(BOARD_MARGIN + 900);
	});

	test("widths are left alone", () => {
		const board = [
			{ x: 70, y: 80, width: 700, height: 500 },
			{ x: 900, y: 80, width: 520, height: 500 },
		];
		tidiedFrames(board, window).forEach((frame, at) => {
			expect(frame.width).toBe(board[at]?.width as number);
		});
	});

	test("a row is levelled to its tallest tile", () => {
		const board = [
			{ x: 0, y: 0, width: 600, height: 500 },
			{ x: 600, y: 0, width: 600, height: 340 },
			// The row below keeps its own height, not the one above.
			{ x: 0, y: 900, width: 600, height: 400 },
		];
		const tidied = tidiedFrames(board, window);
		expect(tidied[0]?.height).toBe(500);
		expect(tidied[1]?.height).toBe(500);
		expect(tidied[2]?.height).toBe(400);
	});

	test("a tile wider than the window is still placed", () => {
		const board = [{ x: 0, y: 0, width: 3000, height: 400 }];
		expect(tidiedFrames(board, window)[0]?.x).toBe(BOARD_MARGIN);
	});

	test("tidying a tidy board changes nothing", () => {
		const board = [
			{ x: 40, y: 900, width: 600, height: 400 },
			{ x: 700, y: 20, width: 600, height: 400 },
			{ x: 30, y: 30, width: 600, height: 400 },
		];
		const once = tidiedFrames(board, window);
		expect(tidiedFrames(once, window)).toEqual(once);
	});

	test("an empty board tidies to nothing", () => {
		expect(tidiedFrames([], window)).toEqual([]);
	});
});
