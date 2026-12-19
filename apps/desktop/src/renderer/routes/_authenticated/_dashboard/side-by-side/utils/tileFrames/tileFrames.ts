/**
 * Where each tile sits on the canvas, and how big it is.
 *
 * The board used to be a flow: tiles filled a row, the row wrapped, and
 * where a tile sat was decided by how many came before it. That is the
 * wrong shape for work that is spatial — you remember that the deploy
 * terminal is bottom right, not that it is the fifth tile. So a tile now
 * carries its own place, and nothing moves unless you move it.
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
/** The air a tile is laid down with, and the margin around the board. */
export const TILE_GAP = 16;

/**
 * Where a tile goes when nobody has placed it: the same grid the board
 * used to be, so a board opened in a version that can move tiles looks
 * exactly like the one that could not.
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
		Math.floor((boxWidth - TILE_GAP * (columns + 1)) / columns),
	);
	const height = Math.max(MIN_TILE_HEIGHT, boxHeight - TILE_GAP * 2);
	return {
		x: TILE_GAP + (index % columns) * (width + TILE_GAP),
		y: TILE_GAP + Math.floor(index / columns) * (height + TILE_GAP),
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
 * they were laid down with. This is what is scrolled and what "fit the
 * whole board" measures.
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
	return { width: width + TILE_GAP, height: height + TILE_GAP };
}

/** Two tiles are clear of each other when this much air is between them. */
function touches(a: TileFrame, b: TileFrame, gap: number): boolean {
	return (
		a.x < b.x + b.width + gap &&
		b.x < a.x + a.width + gap &&
		a.y < b.y + b.height + gap &&
		b.y < a.y + a.height + gap
	);
}

/** The ways out of one neighbour: left of it, right of it, over or under. */
function waysOut(
	frame: TileFrame,
	other: TileFrame,
	gap: number,
): { x: number; y: number }[] {
	return [
		{ x: other.x - frame.width - gap, y: frame.y },
		{ x: other.x + other.width + gap, y: frame.y },
		{ x: frame.x, y: other.y - frame.height - gap },
		{ x: frame.x, y: other.y + other.height + gap },
	];
}

/** True while this frame is sitting on top of any of the others. */
export function overlapsAny(
	frame: TileFrame,
	others: readonly TileFrame[],
	gap = TILE_GAP,
): boolean {
	return others.some((other) => touches(frame, other, gap));
}

/**
 * A tile being moved, kept off the others.
 *
 * Two tiles on top of each other is a board you cannot read: the one
 * underneath is still live — its agent is working, its terminal is
 * printing — and you cannot see it. So a tile being carried slides off
 * whatever it meets, by the shortest way out, and keeps the same air
 * around it that the board lays tiles down with.
 *
 * Each pass clears one neighbour and may walk into the next, so it runs
 * until the board settles. A board tight enough to never settle hands
 * back the last try; the caller is the one that knows where the tile was
 * before, and can leave it there.
 */
export function clearedFrame(
	frame: TileFrame,
	others: readonly TileFrame[],
	gap = TILE_GAP,
): TileFrame {
	// Where it has already been. Squeezed between two tiles, the shortest
	// way out of one is the way back into the other, and without this it
	// would rock between them for ever instead of going round.
	const tried = new Set<string>([`${frame.x},${frame.y}`]);
	let placed = frame;
	for (let pass = 0; pass < 24; pass += 1) {
		const hit = others.find((other) => touches(placed, other, gap));
		if (!hit) return placed;
		let best: { x: number; y: number } | null = null;
		let shortest = Number.POSITIVE_INFINITY;
		for (const way of waysOut(placed, hit, gap)) {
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
 * is a ceiling rather than a shove: the tile stops against it instead of
 * jumping somewhere else while you are still dragging the corner.
 */
export function cappedFrame(
	frame: TileFrame,
	others: readonly TileFrame[],
	gap = TILE_GAP,
): TileFrame {
	let width = frame.width;
	let height = frame.height;
	for (const other of others) {
		const sharesRows =
			frame.y < other.y + other.height + gap &&
			other.y < frame.y + height + gap;
		if (sharesRows && other.x >= frame.x) {
			width = Math.min(
				width,
				Math.max(MIN_TILE_WIDTH, other.x - gap - frame.x),
			);
		}
		const sharesColumns =
			frame.x < other.x + other.width + gap && other.x < frame.x + width + gap;
		if (sharesColumns && other.y >= frame.y) {
			height = Math.min(
				height,
				Math.max(MIN_TILE_HEIGHT, other.y - gap - frame.y),
			);
		}
	}
	return { ...frame, width, height };
}

/**
 * A whole board, untangled.
 *
 * Boards saved before the tiles knew to stay off each other can open with
 * one sitting on top of another, and a tile that is covered is a tile you
 * cannot read. Each one in turn is kept off the ones already settled, so
 * the first tile never moves and the answer is the same every time the
 * board is opened — a board that rearranged itself differently on each
 * run would be worse than one that overlaps.
 */
export function untangledFrames(
	frames: readonly TileFrame[],
	gap = TILE_GAP,
): TileFrame[] {
	const settled: TileFrame[] = [];
	for (const frame of frames) {
		settled.push(clearedFrame(frame, settled, gap));
	}
	return settled;
}
