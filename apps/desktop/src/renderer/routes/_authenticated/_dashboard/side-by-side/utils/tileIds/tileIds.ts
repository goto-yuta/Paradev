/**
 * The screen's tiles, carried in the URL as one comma-separated list. An
 * empty slot is an empty segment: a tile you have added but not filled yet
 * still holds its place in the row.
 */

/** Past this the tiles are too small to work in, whatever the screen. */
export const MAX_TILES = 8;

export function parseTileIds(raw: unknown): (string | null)[] {
	if (typeof raw !== "string" || raw === "") return [];
	return raw
		.split(",")
		.slice(0, MAX_TILES)
		.map((id) => (id === "" ? null : id));
}

export function serializeTileIds(ids: readonly (string | null)[]): string {
	return ids.map((id) => id ?? "").join(",");
}

/** Keeps the row's length: clearing the last tile would otherwise shrink it. */
export function withTileAt(
	ids: readonly (string | null)[],
	index: number,
	workspaceId: string | null,
): (string | null)[] {
	return ids.map((id, at) => (at === index ? workspaceId : id));
}

export function withTileRemoved(
	ids: readonly (string | null)[],
	index: number,
): (string | null)[] {
	return ids.filter((_, at) => at !== index);
}

/** `index` is the tile to add after; the new one is empty. */
export function withTileAddedAfter(
	ids: readonly (string | null)[],
	index: number,
): (string | null)[] {
	if (ids.length >= MAX_TILES) return [...ids];
	const next = [...ids];
	next.splice(index + 1, 0, null);
	return next;
}

/**
 * Move a tile to another place in the list.
 *
 * The rows are read off this order — so many tiles across, then the next
 * row — so moving a tile is also how a tile is taken out of a row: send it
 * past the end of the one it is in and it lands on the next, alone if
 * nothing follows it.
 *
 * `to` is where it should end up once it has been lifted out, so the caller
 * never has to reason about whether its own removal shifted the target.
 */
export function withTileMoved(
	ids: readonly (string | null)[],
	from: number,
	to: number,
): (string | null)[] {
	if (from < 0 || from >= ids.length) return [...ids];
	const landing = Math.min(Math.max(to, 0), ids.length - 1);
	if (landing === from) return [...ids];
	const next = [...ids];
	const [lifted] = next.splice(from, 1);
	next.splice(landing, 0, lifted ?? null);
	return next;
}

export function withTileAdded(
	ids: readonly (string | null)[],
): (string | null)[] {
	return withTileAddedAfter(ids, ids.length - 1);
}
