import type { AccessibleV2Workspace } from "renderer/routes/_authenticated/_dashboard/workspaces/hooks/useAccessibleWorkspaces";
import {
	type BoardColumnKey,
	deriveBoardColumn,
} from "renderer/routes/_authenticated/_dashboard/workspaces/utils/deriveBoardColumn";

export type NowSectionKey = "waiting" | "working" | "finished";

export const NOW_SECTION_ORDER: NowSectionKey[] = [
	"waiting",
	"working",
	"finished",
];

export interface NowSection {
	key: NowSectionKey;
	rows: AccessibleV2Workspace[];
}

const SECTION_FOR_COLUMN: Partial<Record<BoardColumnKey, NowSectionKey>> = {
	attention: "waiting",
	working: "working",
	finished: "finished",
};

function byLatestEvent(
	a: AccessibleV2Workspace,
	b: AccessibleV2Workspace,
): number {
	const left = a.lastAgentEventAt ?? 0;
	const right = b.lastAgentEventAt ?? 0;
	if (left !== right) return right - left;
	return a.name.localeCompare(b.name);
}

/**
 * The three things this screen answers for, across every project: what waits
 * on you, what is running, and what finished while you were elsewhere.
 * Everything else (idle, in review, merged) is left to the full list.
 */
export function nowSections(
	workspaces: readonly AccessibleV2Workspace[],
): NowSection[] {
	const rowsByKey = new Map<NowSectionKey, AccessibleV2Workspace[]>(
		NOW_SECTION_ORDER.map((key) => [key, []]),
	);
	for (const workspace of workspaces) {
		const key = SECTION_FOR_COLUMN[deriveBoardColumn(workspace)];
		if (key === undefined) continue;
		rowsByKey.get(key)?.push(workspace);
	}
	return NOW_SECTION_ORDER.map((key) => ({
		key,
		rows: (rowsByKey.get(key) ?? []).sort(byLatestEvent),
	}));
}

export function nowSectionCounts(
	sections: readonly NowSection[],
): Record<NowSectionKey, number> {
	const counts = { waiting: 0, working: 0, finished: 0 };
	for (const section of sections) counts[section.key] = section.rows.length;
	return counts;
}
