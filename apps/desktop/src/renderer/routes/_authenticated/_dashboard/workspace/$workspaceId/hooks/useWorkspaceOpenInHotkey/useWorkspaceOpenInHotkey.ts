import { useWorkspaceOpenIn } from "renderer/routes/_authenticated/_dashboard/hooks/useWorkspaceOpenIn";
import { useWorkspaceOpenInTarget } from "renderer/routes/_authenticated/_dashboard/hooks/useWorkspaceOpenInTarget";

/**
 * Binds "open in app" to the open workspace for as long as its page is
 * mounted. `enabled` is false for a workspace view that is on screen but not
 * the focused one, so side-by-side does not bind the same key twice.
 */
export function useWorkspaceOpenInHotkey(
	workspaceId: string,
	enabled = true,
): void {
	const target = useWorkspaceOpenInTarget(workspaceId);
	useWorkspaceOpenIn({
		worktreePath: target?.worktreePath ?? null,
		projectId: target?.projectId ?? null,
		hotkeys: enabled,
	});
}
