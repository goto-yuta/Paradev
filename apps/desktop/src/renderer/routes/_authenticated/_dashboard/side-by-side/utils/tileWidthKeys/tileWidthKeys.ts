/**
 * Where a tile's width is remembered.
 *
 * A width belongs to the repository, not to the place on the board. You
 * widen a tile because that repository needs the room — a wide diff, a
 * terminal with long lines — and moving it to the other side of the board,
 * or closing it and opening it again tomorrow, does not change that. So the
 * key is the project, and two tiles showing the same project are the same
 * width, in the same way that they already wear the same frame colour.
 *
 * A tile with nothing in it has no repository to speak for, so it is
 * remembered by its place instead, and keeps whatever room you gave it
 * until something lands there.
 */
export function tileWidthKey({
	projectId,
	index,
}: {
	/** The project in the tile, or null while the tile is empty. */
	projectId: string | null;
	/** Where the tile sits, counting from the first. */
	index: number;
}): string {
	return projectId === null ? `tile:${index}` : `project:${projectId}`;
}

/**
 * Widths saved before they were kept per project.
 *
 * Those are bare numbers — the tile's place — so they are read as places.
 * Without this every width anyone had dragged would be dropped on the first
 * run of a version that keys them by project.
 */
export function withTilePlaceKeys(
	saved: Record<string, number>,
): Record<string, number> {
	return Object.fromEntries(
		Object.entries(saved).map(([key, value]) => [
			/^\d+$/.test(key) ? `tile:${key}` : key,
			value,
		]),
	);
}
