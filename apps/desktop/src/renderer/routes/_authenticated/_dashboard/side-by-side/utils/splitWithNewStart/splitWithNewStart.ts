/** As much of a workspace as choosing the other half needs. */
export interface SplitCandidate {
	id: string;
	/** Set on an archived workspace: not somewhere to look any more. */
	archivedAt: number | null;
	/** Last sign of life, for "the one I was in". */
	touchedAt: number;
}

/**
 * The two tiles the shortcut opens: what you are looking at, and an empty
 * half to start something else in. Pressed away from a workspace there is
 * nothing to keep beside it, so the one you touched last takes that side —
 * the screen is still a before and an after, not a blank page.
 */
export function splitWithNewStart(
	currentWorkspaceId: string | null,
	workspaces: readonly SplitCandidate[],
): (string | null)[] {
	if (currentWorkspaceId !== null) return [currentWorkspaceId, null];
	const recent = workspaces
		.filter((workspace) => workspace.archivedAt === null)
		.slice()
		.sort((a, b) => b.touchedAt - a.touchedAt);
	return [recent[0]?.id ?? null, null];
}
