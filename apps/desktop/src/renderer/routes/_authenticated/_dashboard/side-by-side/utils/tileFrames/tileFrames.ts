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
