/**
 * What was standing on the board when you last left it.
 *
 * The board keeps its tiles in the address bar, which is the right place
 * while you are on it — a board is a thing you can send someone — and no
 * place at all once you are somewhere else. Opening the board from the rail
 * would then hand you an empty one. So the board drops this crumb on its
 * way out, and whoever opens it next picks it up.
 */
const TILES_KEY = "side-by-side-tiles";

export function writeLastTiles(ids: string): void {
	try {
		localStorage.setItem(TILES_KEY, ids);
	} catch {
		// Storage shut off: the board still works, it just forgets where it
		// was. Opening it from the rail gives an empty one, as before.
	}
}

export function readLastTiles(): string | null {
	try {
		const saved = localStorage.getItem(TILES_KEY);
		return saved !== null && saved.length > 0 ? saved : null;
	} catch {
		return null;
	}
}
