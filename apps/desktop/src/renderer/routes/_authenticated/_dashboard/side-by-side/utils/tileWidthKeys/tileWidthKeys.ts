/**
 * Where a tile's place on the canvas is remembered.
 *
 * A place belongs to the repository, not to the place on the board. You
 * widen a tile because that repository needs the room — a wide diff, a
 * terminal with long lines — and moving it to the other side of the board,
 * or closing it and opening it again tomorrow, does not change that. So the
 * key is the project, in the same way that two tiles showing one project
 * already wear the same frame colour.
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
