import { create } from "zustand";

/**
 * The board's own doings, offered to the rest of the app.
 *
 * Where each tile sits, which pane holds which terminal, how wide the
 * window is — only the board's screen knows any of it, so walking to a
 * waiting terminal or putting the tiles in order can only be done there.
 * But they are wanted from wherever you are: from a key pressed on
 * another screen, from the command palette with the board not even open.
 *
 * So the board leaves word here of what it can do while it is up, and an
 * ask made with the board shut is remembered rather than refused: the
 * caller sends you to the board, and the board does it as soon as it is
 * standing. The memory lapses after a few seconds, so an ask that found
 * nothing does not fire into a later visit.
 */
const ASK_LASTS_MS = 8_000;

export type BoardAsk = "waiting" | "tidy" | "fit";

interface BoardCommandsState {
	/** Terminals waiting on a person, as the board last counted them. */
	waitingCount: number;
	/** What the board can do right now. Null while it is not on screen. */
	doing: Record<BoardAsk, (() => void) | null>;
	asked: { what: BoardAsk; at: number } | null;
	tell: (doing: Record<BoardAsk, (() => void) | null>, count: number) => void;
	/** Do it now if the board is here; otherwise remember the ask. */
	ask: (what: BoardAsk) => boolean;
	/** The board, once it is up: what was asked, recently enough to matter. */
	peekAsk: () => BoardAsk | null;
	clearAsk: () => void;
}

const NOTHING: Record<BoardAsk, (() => void) | null> = {
	waiting: null,
	tidy: null,
	fit: null,
};

export const useBoardCommandsStore = create<BoardCommandsState>((set, get) => ({
	waitingCount: 0,
	doing: NOTHING,
	asked: null,
	tell: (doing, count) => set({ doing, waitingCount: count }),
	ask: (what) => {
		const now = get().doing[what];
		if (now) {
			now();
			return true;
		}
		set({ asked: { what, at: Date.now() } });
		return false;
	},
	peekAsk: () => {
		const asked = get().asked;
		if (asked === null) return null;
		if (Date.now() - asked.at > ASK_LASTS_MS) {
			set({ asked: null });
			return null;
		}
		return asked.what;
	},
	clearAsk: () => set({ asked: null }),
}));

/** Nothing of the board is on screen any more. */
export function forgetBoard(): void {
	useBoardCommandsStore.getState().tell(NOTHING, 0);
}
