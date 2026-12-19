/**
 * The terminals on the board that have stopped and are waiting on you.
 *
 * A board is several workspaces at once and each one can hold several
 * terminals, most of them out of sight in a tab you are not looking at.
 * So the board keeps a list: how many are waiting, and where each one is,
 * which is all it takes to say the number out loud and to walk to the
 * next one.
 *
 * The order is the board's own — tile by tile, and inside a tile the
 * order the host gave them — so going round the list twice goes to the
 * same terminals in the same order.
 */
export interface WaitingTurn {
	/** Which tile it stands in. */
	index: number;
	workspaceId: string;
	terminalId: string;
}

/** Every waiting terminal on the board, in the board's own order. */
export function waitingTurns(
	tiles: readonly (string | null)[],
	byWorkspace: Readonly<Record<string, readonly string[]>>,
): WaitingTurn[] {
	const turns: WaitingTurn[] = [];
	const seen = new Set<string>();
	tiles.forEach((workspaceId, index) => {
		if (workspaceId === null) return;
		// The same workspace can stand in two tiles. Its terminals are
		// counted once: there is one agent waiting, not two.
		if (seen.has(workspaceId)) return;
		seen.add(workspaceId);
		for (const terminalId of byWorkspace[workspaceId] ?? []) {
			turns.push({ index, workspaceId, terminalId });
		}
	});
	return turns;
}

/**
 * The next one to go to.
 *
 * Pressing again moves on rather than going back to the same terminal,
 * and the end of the list comes round to the beginning. When the one you
 * were last sent to has answered and left the list, the walk starts again
 * from the top rather than guessing where it would have been.
 */
export function nextTurn(
	turns: readonly WaitingTurn[],
	after: WaitingTurn | null,
): WaitingTurn | null {
	if (turns.length === 0) return null;
	const at = after
		? turns.findIndex(
				(turn) =>
					turn.terminalId === after.terminalId &&
					turn.workspaceId === after.workspaceId,
			)
		: -1;
	return turns[(at + 1) % turns.length] ?? null;
}
