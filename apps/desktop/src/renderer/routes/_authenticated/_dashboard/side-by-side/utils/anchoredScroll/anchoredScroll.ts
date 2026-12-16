/**
 * Where the board has to be scrolled to for the point you are pointing at to
 * stay where it is while the board's drawn size changes.
 *
 * Everything is along one axis, and in the window's pixels. `at` is measured
 * from the near edge of the window onto the board, so the board pixel under
 * it is `(scroll + at) / from`; for that same board pixel to be under it
 * again at the new size, the scroll has to be `that * to - at`.
 */
export function anchoredScroll({
	from,
	to,
	scroll,
	at,
}: {
	/** What the board was drawn at. */
	from: number;
	/** What it is about to be drawn at. */
	to: number;
	/** How far the board is scrolled now. */
	scroll: number;
	/** The point to keep still, from the near edge of the window. */
	at: number;
}): number {
	return (scroll + at) * (to / from) - at;
}
