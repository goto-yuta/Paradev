import { create } from "zustand";

/**
 * What the board is waiting on, told to the rest of the app.
 *
 * The count and the walk belong to the board's own screen — it is the
 * only thing that knows where each tile sits and which pane holds which
 * terminal. But you want to get to a waiting terminal from wherever you
 * are, including from the command palette with the board not even open.
 * So the board leaves word here: how many are waiting, and how to walk to
 * the next one while it is on screen.
 *
 * Asking with the board shut is remembered rather than refused: the
 * caller sends you to the board, and the board does it as soon as it
 * knows what is waiting. The memory lapses after a few seconds, so an ask
 * that found nothing waiting does not fire into a later visit.
 */
const ASK_LASTS_MS = 8_000;

interface BoardWaitingState {
	/** Terminals waiting on a person, as the board last counted them. */
	count: number;
	/** Walk to the next one. Null while the board is not on screen. */
	goTo: (() => void) | null;
	/** When the walk was asked for with the board shut. */
	askedAt: number | null;
	tell: (board: { count: number; goTo: (() => void) | null }) => void;
	/** Do it now if the board is here; otherwise remember the ask. */
	ask: () => boolean;
	/** The board, once it is up: was it asked, recently enough to matter? */
	takeAsked: () => boolean;
}

export const useBoardWaitingStore = create<BoardWaitingState>((set, get) => ({
	count: 0,
	goTo: null,
	askedAt: null,
	tell: (board) => set({ count: board.count, goTo: board.goTo }),
	ask: () => {
		const walk = get().goTo;
		if (walk) {
			walk();
			return true;
		}
		set({ askedAt: Date.now() });
		return false;
	},
	takeAsked: () => {
		const at = get().askedAt;
		if (at === null) return false;
		set({ askedAt: null });
		return Date.now() - at <= ASK_LASTS_MS;
	},
}));
