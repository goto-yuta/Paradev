import { agentStatusFromEvent } from "@superset/shared/agent-status";
import { useTerminalAgentBinding } from "renderer/hooks/host-service/useTerminalAgentBindings";
import { useOnBoard } from "renderer/hooks/useOnBoard";

interface TerminalWaitingRingProps {
	workspaceId: string;
	terminalId: string;
}

/**
 * The blink that says this terminal is waiting on you.
 *
 * It rings the terminal itself rather than the tile it stands in: a tile
 * holds a whole workspace, often split, and a frame around all of it only
 * tells you which project to go and look through. The ring is on the one
 * pane that has stopped and is waiting for an answer.
 *
 * What it reads is the agent's last event, not the workspace's status:
 * `review` is cleared the moment the terminal is looked at, so the pane
 * you are reading would never be marked — and that is the pane that is
 * waiting. The blink ends when the agent starts working again.
 *
 * Only on the board. On the workspace screen you are looking straight at
 * the terminal and a blinking frame would be noise.
 */
export function TerminalWaitingRing({
	workspaceId,
	terminalId,
}: TerminalWaitingRingProps) {
	const onBoard = useOnBoard();
	const binding = useTerminalAgentBinding(workspaceId, terminalId);
	if (!onBoard || !binding) return null;
	// Anything but a turn in progress: stopped (its turn is over and yours
	// has begun), asking for permission, or failed. An agent that has only
	// just attached has not had a turn, so it waits for nothing.
	const was = agentStatusFromEvent(binding.lastEventType);
	if (was !== "review" && was !== "permission" && was !== "failed") return null;
	return (
		<span
			aria-hidden="true"
			// Inside the pane's own edges, and only its opacity loops, so the
			// blink costs the compositor and nothing else.
			className="pointer-events-none absolute inset-0 z-20 animate-[board-waiting_1.4s_ease-in-out_infinite]"
			style={{
				boxShadow: `inset 0 0 0 2px ${
					was === "failed" ? "var(--color-destructive)" : "var(--color-warning)"
				}`,
			}}
		/>
	);
}
