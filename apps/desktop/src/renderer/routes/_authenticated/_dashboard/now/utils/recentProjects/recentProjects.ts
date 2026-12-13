import type { AccessibleV2Workspace } from "renderer/routes/_authenticated/_dashboard/workspaces/hooks/useAccessibleWorkspaces";

/**
 * Projects in the order you last worked in them, most recent first — the
 * fallback and the tie-breaker for {@link guessProject}. Archived workspaces
 * say nothing about where you are now, so they are left out.
 */
export function recentProjectIds(
	workspaces: readonly AccessibleV2Workspace[],
): string[] {
	const touchedAt = new Map<string, number>();
	for (const workspace of workspaces) {
		if (workspace.projectId === null) continue;
		if (workspace.archivedAt !== null) continue;
		const at = workspace.lastAgentEventAt ?? workspace.createdAt.getTime();
		const known = touchedAt.get(workspace.projectId);
		if (known === undefined || at > known)
			touchedAt.set(workspace.projectId, at);
	}
	return [...touchedAt.entries()]
		.sort(([, left], [, right]) => right - left)
		.map(([projectId]) => projectId);
}
