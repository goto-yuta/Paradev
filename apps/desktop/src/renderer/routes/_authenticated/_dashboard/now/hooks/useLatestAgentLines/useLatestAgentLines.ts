import { useQueries } from "@tanstack/react-query";
import { useMemo } from "react";
import { getHostServiceClientByUrl } from "renderer/lib/host-service-client";
import type { AccessibleV2Workspace } from "renderer/routes/_authenticated/_dashboard/workspaces/hooks/useAccessibleWorkspaces";
import { useLocalHostService } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";
import { latestAgentLine } from "../../utils/latestAgentLine";

/** Transcript budget per row: enough tail to find a line, small enough that a
 *  screenful of rows does not ask the host for a megabyte. */
const TRANSCRIPT_MAX_CHARS = 2000;

/** How many rows read a transcript at once. */
const MAX_ROWS_READ = 24;

interface AgentLineTarget {
	workspaceId: string;
	terminalId: string;
	lastEventAt: number;
}

export function agentLineTargets(
	rows: readonly AccessibleV2Workspace[],
	machineId: string | null,
): AgentLineTarget[] {
	const targets: AgentLineTarget[] = [];
	for (const row of rows) {
		if (row.hostType !== "local-device" || row.hostId !== machineId) continue;
		let latest: AgentLineTarget | null = null;
		for (const terminal of row.seenMarks.terminals) {
			if (latest !== null && terminal.lastEventAt <= latest.lastEventAt) {
				continue;
			}
			latest = {
				workspaceId: row.id,
				terminalId: terminal.terminalId,
				lastEventAt: terminal.lastEventAt,
			};
		}
		if (latest !== null) targets.push(latest);
		if (targets.length >= MAX_ROWS_READ) break;
	}
	return targets;
}

/**
 * The last line each row's busiest terminal wrote, so a list row says what is
 * happening instead of only that something is. Keyed by the terminal's last
 * event, so a new event reads again and a quiet terminal never re-reads.
 *
 * Rows on another machine or in the cloud are left out: this reads the local
 * host-service only.
 */
export function useLatestAgentLines(
	rows: readonly AccessibleV2Workspace[],
): Map<string, string> {
	const { machineId, activeHostUrl } = useLocalHostService();
	const targets = useMemo(
		() => agentLineTargets(rows, machineId),
		[rows, machineId],
	);

	const results = useQueries({
		queries: targets.map((target) => ({
			queryKey: [
				"now-latest-agent-line",
				activeHostUrl,
				target.workspaceId,
				target.terminalId,
				target.lastEventAt,
			] as const,
			enabled: Boolean(activeHostUrl),
			staleTime: Number.POSITIVE_INFINITY,
			refetchOnWindowFocus: false,
			queryFn: async () => {
				if (!activeHostUrl) return null;
				const transcript = await getHostServiceClientByUrl(
					activeHostUrl,
				).terminal.transcript.query({
					workspaceId: target.workspaceId,
					terminalId: target.terminalId,
					maxChars: TRANSCRIPT_MAX_CHARS,
				});
				return latestAgentLine(transcript.text);
			},
		})),
	});

	return useMemo(() => {
		const lines = new Map<string, string>();
		targets.forEach((target, index) => {
			const line = results[index]?.data;
			if (typeof line === "string" && line.length > 0) {
				lines.set(target.workspaceId, line);
			}
		});
		return lines;
	}, [targets, results]);
}
