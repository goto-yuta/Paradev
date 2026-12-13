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

export function withTileAdded(
	ids: readonly (string | null)[],
): (string | null)[] {
	return withTileAddedAfter(ids, ids.length - 1);
}
