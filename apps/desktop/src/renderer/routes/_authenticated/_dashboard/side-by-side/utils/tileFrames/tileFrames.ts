/**
 * Where each tile sits on the canvas, and how big it is.
 *
 * The board used to be a flow: tiles filled a row, the row wrapped, and
 * where a tile sat was decided by how many came before it. That is the
 * wrong shape for work that is spatial — you remember that the deploy
 * terminal is bottom right, not that it is the fifth tile. So a tile now
 * carries its own place, and nothing moves unless you move it.
 *
 * Tiles sit flush. Two of them side by side share an edge and read as one
 * sheet of work rather than two windows with a draught between them, and
 * a tile carried near another is pulled the last few pixels onto its edge
 * — by hand, at a board drawn half size, nobody lands on it exactly.
 *
 * Coordinates are the board's own pixels, measured from its top left, and
 * never negative: the canvas can be pushed around and drawn at any size,
 * but the board itself has a corner, and a tile dragged past it stops.
 */
export interface TileFrame {
	x: number;
	y: number;
	width: number;
	height: number;
}

/** Below this a tile is too narrow to work in. */
export const MIN_TILE_WIDTH = 520;
/** And too short: a terminal needs rows as much as columns. */
export const MIN_TILE_HEIGHT = 340;
/** The air around the board, and where the first tile is laid down. */
export const BOARD_MARGIN = 16;
/** How near an edge has to come before it is pulled onto its neighbour. */
export const SNAP_REACH = 12;

/**
 * Where a tile goes when nobody has placed it: across the window and then
 * wrapping, edge to edge, so a board nobody has arranged is one sheet
 * split into panes.
 */
export function defaultFrame({
	index,
	perRow,
	boxWidth,
	boxHeight,
}: {
	index: number;
	/** How many fit across the window at a workable width. */
	perRow: number;
	boxWidth: number;
	boxHeight: number;
}): TileFrame {
	const columns = Math.max(1, perRow);
	const width = Math.max(
		MIN_TILE_WIDTH,
		Math.floor((boxWidth - BOARD_MARGIN * 2) / columns),
	);
	const height = Math.max(MIN_TILE_HEIGHT, boxHeight - BOARD_MARGIN * 2);
	return {
		x: BOARD_MARGIN + (index % columns) * width,
		y: BOARD_MARGIN + Math.floor(index / columns) * height,
		width,
		height,
	};
}

/** Moved by a drag, kept on the board. */
export function movedFrame(
	frame: TileFrame,
	by: { x: number; y: number },
): TileFrame {
	return {
		...frame,
		x: Math.max(0, Math.round(frame.x + by.x)),
		y: Math.max(0, Math.round(frame.y + by.y)),
	};
}

/**
 * Resized by a drag of one edge or the corner. The top left stays put —
 * these are the right and bottom edges — so a tile never walks away from
 * where you left it while you are making it bigger.
 */
export function resizedFrame(
	frame: TileFrame,
	by: { x: number; y: number },
	edge: "right" | "bottom" | "corner",
): TileFrame {
	const wider = edge === "right" || edge === "corner";
	const taller = edge === "bottom" || edge === "corner";
	return {
		...frame,
		width: wider
			? Math.max(MIN_TILE_WIDTH, Math.round(frame.width + by.x))
			: frame.width,
		height: taller
			? Math.max(MIN_TILE_HEIGHT, Math.round(frame.height + by.y))
			: frame.height,
	};
}

/** Grown or shrunk by a key, in place. */
export function stretchedFrame(frame: TileFrame, by: number): TileFrame {
	return {
		...frame,
		width: Math.max(MIN_TILE_WIDTH, frame.width + by),
		height: Math.max(MIN_TILE_HEIGHT, frame.height + by),
	};
}

/**
 * How much board the tiles take up, with the same air around them that
 * the first one is laid down with. This is what is scrolled and what
 * "fit the whole board" measures.
 */
export function boardExtent(frames: readonly TileFrame[]): {
	width: number;
	height: number;
} {
	let width = 0;
	let height = 0;
	for (const frame of frames) {
		width = Math.max(width, frame.x + frame.width);
		height = Math.max(height, frame.y + frame.height);
	}
	return { width: width + BOARD_MARGIN, height: height + BOARD_MARGIN };
}

/**
 * Two tiles are on top of each other. Sharing an edge is not: flush is
 * where tiles are meant to end up, so the test is strict on every side.
 */
function touches(a: TileFrame, b: TileFrame): boolean {
	return (
		a.x < b.x + b.width &&
		b.x < a.x + a.width &&
		a.y < b.y + b.height &&
		b.y < a.y + a.height
	);
}

/** The ways out of one neighbour: left of it, right of it, over or under. */
function waysOut(
	frame: TileFrame,
	other: TileFrame,
): { x: number; y: number }[] {
	return [
		{ x: other.x - frame.width, y: frame.y },
		{ x: other.x + other.width, y: frame.y },
		{ x: frame.x, y: other.y - frame.height },
		{ x: frame.x, y: other.y + other.height },
	];
}

/** The nearest line worth jumping to, or where it already is. */
function nearest(
	from: number,
	lines: readonly number[],
	reach: number,
): number {
	let best = from;
	let shortest = Number.POSITIVE_INFINITY;
	for (const line of lines) {
		const far = Math.abs(line - from);
		// A tie keeps the line found first: they are offered flush-against
		// before lined-up-with, which is the one a carried tile is after.
		if (far <= reach && far < shortest) {
			shortest = far;
			best = line;
		}
	}
	return best;
}

/**
 * A tile being carried, pulled onto the edges it comes near.
 *
 * Each axis is pulled on its own, which is what makes the common move
 * work: carry a tile to the right of another and its left edge takes the
 * neighbour's right edge while its top takes the neighbour's top, so the
 * two land as one sheet without you aiming at a pixel. The lines offered
 * are the neighbour's far edge (flush beside it) and its near edges
 * (lined up with it); nothing else is worth a jump.
 */
export function snappedFrame(
	frame: TileFrame,
	others: readonly TileFrame[],
	reach = SNAP_REACH,
): TileFrame {
	if (others.length === 0) return frame;
	const xs: number[] = [];
	const ys: number[] = [];
	for (const other of others) {
		xs.push(
			other.x + other.width,
			other.x - frame.width,
			other.x,
			other.x + other.width - frame.width,
		);
		ys.push(
			other.y + other.height,
			other.y - frame.height,
			other.y,
			other.y + other.height - frame.height,
		);
	}
	return {
		...frame,
		x: Math.max(0, nearest(frame.x, xs, reach)),
		y: Math.max(0, nearest(frame.y, ys, reach)),
	};
}

/**
 * A tile being resized, its moving edges pulled onto the neighbours'.
 *
 * Only the right and bottom edges move, so the lines on offer are the
 * ones those edges can land on: a neighbour's near edge, which is flush
 * against it, and its far edge, which makes this tile end where that one
 * ends.
 */
export function snappedSize(
	frame: TileFrame,
	others: readonly TileFrame[],
	edge: "right" | "bottom" | "corner",
	reach = SNAP_REACH,
): TileFrame {
	if (others.length === 0) return frame;
	const widths: number[] = [];
	const heights: number[] = [];
	for (const other of others) {
		widths.push(other.x - frame.x, other.x + other.width - frame.x);
		heights.push(other.y - frame.y, other.y + other.height - frame.y);
	}
	const wider = edge === "right" || edge === "corner";
	const taller = edge === "bottom" || edge === "corner";
	return {
		...frame,
		width: wider
			? Math.max(MIN_TILE_WIDTH, nearest(frame.width, widths, reach))
			: frame.width,
		height: taller
			? Math.max(MIN_TILE_HEIGHT, nearest(frame.height, heights, reach))
			: frame.height,
	};
}

/** True while this frame is sitting on top of any of the others. */
export function overlapsAny(
	frame: TileFrame,
	others: readonly TileFrame[],
): boolean {
	return others.some((other) => touches(frame, other));
}

/**
 * A tile being moved, kept off the others.
 *
 * Two tiles on top of each other is a board you cannot read: the one
 * underneath is still live — its agent is working, its terminal is
 * printing — and you cannot see it. So a tile being carried slides off
 * whatever it meets, by the shortest way out, and comes to rest against
 * it rather than a gap away.
 *
 * Each pass clears one neighbour and may walk into the next, so it runs
 * until the board settles. A board tight enough to never settle hands
 * back the last try; the caller is the one that knows where the tile was
 * before, and can leave it there.
 */
export function clearedFrame(
	frame: TileFrame,
	others: readonly TileFrame[],
): TileFrame {
	// Where it has already been. Squeezed between two tiles, the shortest
	// way out of one is the way back into the other, and without this it
	// would rock between them for ever instead of going round.
	const tried = new Set<string>([`${frame.x},${frame.y}`]);
	let placed = frame;
	for (let pass = 0; pass < 24; pass += 1) {
		const hit = others.find((other) => touches(placed, other));
		if (!hit) return placed;
		let best: { x: number; y: number } | null = null;
		let shortest = Number.POSITIVE_INFINITY;
		for (const way of waysOut(placed, hit)) {
			// Off the board is not a way out, and neither is a place this
			// tile has already been pushed away from.
			if (way.x < 0 || way.y < 0) continue;
			if (tried.has(`${way.x},${way.y}`)) continue;
			const far = Math.abs(way.x - placed.x) + Math.abs(way.y - placed.y);
			if (far < shortest) {
				shortest = far;
				best = way;
			}
		}
		if (!best) return placed;
		tried.add(`${best.x},${best.y}`);
		placed = { ...placed, x: best.x, y: best.y };
	}
	return placed;
}

/**
 * A tile being resized, stopped at its neighbours.
 *
 * Growing moves the right and bottom edges only, so a neighbour in the way
 * is a ceiling rather than a shove: the tile stops flush against it
 * instead of jumping somewhere else while you are still dragging the
 * corner.
 */
export function cappedFrame(
	frame: TileFrame,
	others: readonly TileFrame[],
): TileFrame {
	let width = frame.width;
	let height = frame.height;
	for (const other of others) {
		const sharesRows =
			frame.y < other.y + other.height && other.y < frame.y + height;
		if (sharesRows && other.x >= frame.x) {
			width = Math.min(width, Math.max(MIN_TILE_WIDTH, other.x - frame.x));
		}
		const sharesColumns =
			frame.x < other.x + other.width && other.x < frame.x + width;
		if (sharesColumns && other.y >= frame.y) {
			height = Math.min(height, Math.max(MIN_TILE_HEIGHT, other.y - frame.y));
		}
	}
	return { ...frame, width, height };
}

/**
 * Every tile gathered back into neat rows, in the order they are read.
 *
 * A canvas you can put anything anywhere on becomes, after a week, a
 * canvas with things anywhere. This is the one stroke that puts it right:
 * tiles are taken in reading order — top to bottom, then left to right —
 * and laid out from the board's corner, flush, wrapping when the row has
 * used up the window's width.
 *
 * Widths are kept: a tile you made wide is a tile you wanted wide, and
 * width is what a terminal is mostly read by. Heights are levelled row by
 * row, to the tallest in the row — a row of tiles with ragged feet leaves
 * holes under the short ones, which is the thing that makes a board hard
 * to read. Making everything the same again is a different wish, and
 * fitting the board to the window already grants it.
 *
 * Tidying a tidy board changes nothing.
 */
export function tidiedFrames(
	frames: readonly TileFrame[],
	boxWidth: number,
): TileFrame[] {
	if (frames.length === 0) return [];
	const order = frames
		.map((frame, index) => ({ frame, index }))
		.sort((a, b) => a.frame.y - b.frame.y || a.frame.x - b.frame.x);
	// A tile wider than the window still has to go somewhere, so the row is
	// at least as wide as the widest tile.
	const widest = frames.reduce((most, frame) => Math.max(most, frame.width), 0);
	const budget = Math.max(boxWidth - BOARD_MARGIN * 2, widest);
	const tidied: TileFrame[] = new Array(frames.length);
	// Who is in the row being laid, so it can be levelled once it is full.
	let row: number[] = [];
	let x = BOARD_MARGIN;
	let y = BOARD_MARGIN;
	let tallest = 0;
	const level = () => {
		for (const at of row) {
			const frame = tidied[at];
			if (frame) tidied[at] = { ...frame, height: tallest };
		}
	};
	for (const { frame, index } of order) {
		if (x > BOARD_MARGIN && x - BOARD_MARGIN + frame.width > budget) {
			level();
			row = [];
			x = BOARD_MARGIN;
			y += tallest;
			tallest = 0;
		}
		tidied[index] = { ...frame, x, y };
		row.push(index);
		x += frame.width;
		tallest = Math.max(tallest, frame.height);
	}
	level();
	return tidied;
}

/**
 * How far an edge is pulled when a saved board is opened. Wider than the
 * reach of a drag, because what it is mostly closing is the 16px of air
 * that tiles used to be laid down with.
 */
export const OPEN_TIDY_REACH = 24;

/**
 * A whole board, settled: overlaps undone and near edges closed up.
 *
 * Two things are wrong with a board that was saved by an older version.
 * One is overlaps, from before the tiles knew to stay off each other: a
 * covered tile cannot be read while its agent works on. The other is the
 * air — tiles were laid down 16px apart, and tiles sit flush now, so that
 * gap is a seam left over from a rule that no longer exists.
 *
 * Each tile in turn is pulled onto the edges of the ones already settled
 * and then kept off them, so the first tile never moves and the answer is
 * the same every time the board is opened — a board that rearranged
 * itself differently on each run would be worse than one that overlaps.
 */
export function untangledFrames(
	frames: readonly TileFrame[],
	reach = OPEN_TIDY_REACH,
): TileFrame[] {
	const settled: TileFrame[] = [];
	for (const frame of frames) {
		settled.push(clearedFrame(snappedFrame(frame, settled, reach), settled));
	}
	return settled;
}
