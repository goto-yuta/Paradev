import { useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { toast } from "@superset/ui/sonner";
import { useCallback, useRef, useState } from "react";
import { useAgentChoices } from "renderer/hooks/useAgentChoices";
import {
	agentLaunchPreset,
	useResolveOpenAsChat,
} from "renderer/hooks/useResolveOpenAsChat";
import { AGENT_STORAGE_KEY } from "renderer/routes/_authenticated/components/DashboardNewWorkspaceModal/components/DashboardNewWorkspaceForm/PromptGroup/types";
import { useLocalHostService } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";
import { useWorkspaceCreates } from "renderer/stores/workspace-creates";

/**
 * Starts a workspace in a project with one sentence as the agent's first
 * turn, and hands back its id instead of navigating to it — so a caller that
 * already has somewhere to put it (a tile on the side-by-side screen) can
 * fill that place rather than leaving the screen. The agent is the one you
 * picked last on the create surface, so starting here and starting there
 * give you the same thing.
 */
export function useStartWorkspaceWithPrompt() {
	const { t } = useLingui();
	const { machineId, activeHostUrl } = useLocalHostService();
	const { agents } = useAgentChoices(activeHostUrl);
	const { submit } = useWorkspaceCreates();
	const resolveOpenAsChat = useResolveOpenAsChat();
	const busy = useRef(false);
	const [isPending, setIsPending] = useState(false);

	const startWorkspace = useCallback(
		async (projectId: string, prompt: string): Promise<string | null> => {
			if (busy.current) return null;
			if (!machineId) {
				toast.error(t({ message: "Host service is not running" }));
				return null;
			}
			const terminalAgents = agents.filter((agent) => agent.id !== "superset");
			const stored = window.localStorage.getItem(AGENT_STORAGE_KEY);
			const choice =
				terminalAgents.find((option) => option.id === stored) ??
				terminalAgents[0] ??
				null;
			busy.current = true;
			setIsPending(true);
			try {
				// No agent on this device is not a reason to refuse: the workspace
				// is still worth having, it just opens without a first turn.
				const openAsChat =
					choice !== null &&
					(await resolveOpenAsChat(agentLaunchPreset(choice)));
				const { workspaceId, completed } = submit({
					hostId: machineId,
					snapshot: {
						id: crypto.randomUUID(),
						projectId,
						...(choice === null
							? {}
							: {
									agents: [
										{
											agent: choice.id,
											prompt,
											...(openAsChat ? { surface: "chat" as const } : {}),
										},
									],
								}),
					},
				});
				// Not awaited: the caller shows the workspace as soon as it has an
				// id (the create is already in the cached list), and setup takes
				// its time. A failure still has to be said out loud.
				void completed.then((outcome) => {
					if (outcome.ok) return;
					toast.error(t({ message: "Couldn't start that workspace" }), {
						description: outcome.error,
					});
				});
				return workspaceId;
			} catch (error) {
				toast.error(t({ message: "Couldn't start that workspace" }), {
					description: errorMessage(error, t({ message: "Unknown error" })),
				});
				return null;
			} finally {
				busy.current = false;
				setIsPending(false);
			}
		},
		[agents, machineId, resolveOpenAsChat, submit, t],
	);

	return { startWorkspace, isPending };
}
