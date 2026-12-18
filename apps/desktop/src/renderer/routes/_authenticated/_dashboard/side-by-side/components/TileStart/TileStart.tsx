import { Trans } from "@lingui/react/macro";
import { useCallback } from "react";
import { useStartWorkspaceWithPrompt } from "renderer/hooks/useStartWorkspaceWithPrompt";
import { NowStartLine } from "renderer/routes/_authenticated/_dashboard/now/components/NowStartLine";
import {
	type StartRequest,
	useStartLine,
} from "renderer/routes/_authenticated/_dashboard/now/hooks/useStartLine";
import { useOpenEmptyProjectModal } from "renderer/stores/add-repository-modal";

interface TileStartProps {
	/** Hands the tile the workspace that was just started, to show in place. */
	onStarted: (workspaceId: string) => void;
	/** This is the tile you are looking at, so the box takes the caret. */
	autoFocus: boolean;
}

/**
 * An empty tile, put to work: the same sentence box as the "Now" screen, but
 * what it starts stays here. That is the point of the shortcut — one half
 * keeps what you were doing, the other half starts something else, in
 * another repository if the sentence says so.
 */
export function TileStart({ onStarted, autoFocus }: TileStartProps) {
	const { startWorkspace } = useStartWorkspaceWithPrompt();
	const openEmptyProject = useOpenEmptyProjectModal();
	const startLine = useStartLine(
		useCallback(
			async ({ projectId, prompt }: StartRequest) => {
				const workspaceId = await startWorkspace(projectId, prompt);
				if (workspaceId !== null) onStarted(workspaceId);
			},
			[onStarted, startWorkspace],
		),
	);

	// A project made from here is where you meant to start, so the box is
	// pointed at it and the caret stays where it was. Closed without making
	// one: nothing moves.
	const makeProject = async () => {
		const made = await openEmptyProject();
		if (made !== null) startLine.onPickProject(made.projectId);
	};

	return (
		<div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto p-5">
			<div className="w-full max-w-xl">
				<p className="pb-2.5 text-center text-muted-foreground text-sm">
					<Trans>Start something here. Any project — not just this one.</Trans>
				</p>
				<NowStartLine
					{...startLine}
					autoFocus={autoFocus}
					onNewProject={() => void makeProject()}
				/>
			</div>
		</div>
	);
}
