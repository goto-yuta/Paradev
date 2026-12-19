import { msg } from "@lingui/core/macro";
import { i18n } from "@superset/i18n";
import { CANONICAL_URLS } from "@superset/shared/constants";
import { toast } from "@superset/ui/sonner";
import {
	BellRingIcon,
	BookOpenIcon,
	HistoryIcon,
	LayoutGridIcon,
	ScanIcon,
	SettingsIcon,
} from "lucide-react";
import { TbStack2 } from "react-icons/tb";
import {
	type BoardAsk,
	useBoardCommandsStore,
} from "renderer/stores/board-commands";
import { type SwitcherOpenedVia, useFrameStackStore } from "../../core/frames";
import type {
	Command,
	CommandContext,
	CommandProvider,
} from "../../core/types";
import { RecentlyViewedFrame } from "../../ui/RecentlyViewed/RecentlyViewedFrame";
import { settingsTabCommands } from "../settings/commands";

export const WORKSPACES_COMMAND_ID = "nav.workspaces";

export function openWorkspaceList(
	options: { via?: SwitcherOpenedVia; holdsModifier?: boolean } = {},
): void {
	useFrameStackStore.getState().openSwitcher({
		via: options.via ?? "command",
		holdsModifier: options.holdsModifier ?? false,
	});
}

export function toggleWorkspaceList(): void {
	const { open, root, setOpen } = useFrameStackStore.getState();
	if (open && root === "switcher") setOpen(false);
	else openWorkspaceList({ via: "pill" });
}

/**
 * Ask the board for something, wherever you are.
 *
 * With the board on screen it happens at once. With the board shut the
 * ask is remembered rather than refused, and you are sent there: the
 * board does it as soon as it is standing.
 */
function askBoard(ctx: CommandContext, what: BoardAsk): void {
	if (useBoardCommandsStore.getState().ask(what)) return;
	ctx.navigate("/side-by-side");
}

export const navigationProvider: CommandProvider = {
	id: "navigation",
	provide: () => {
		const commands: Command[] = [
			{
				id: "nav.settings",
				title: msg({ message: "Settings" }),
				section: "navigation",
				icon: SettingsIcon,
				hotkeyId: "OPEN_SETTINGS",
				children: settingsTabCommands,
				run: (ctx) => ctx.navigate("/settings/account"),
			},
			{
				id: "nav.recentlyViewed",
				title: msg({
					message: "Recently Viewed",
				}),
				section: "navigation",
				icon: HistoryIcon,
				keywords: ["history", "recent", "back"],
				renderFrame: () => <RecentlyViewedFrame />,
			},
			{
				id: WORKSPACES_COMMAND_ID,
				title: msg({
					message: "Workspaces",
				}),
				section: "navigation",
				icon: TbStack2,
				hotkeyId: "OPEN_WORKSPACE_LIST",
				keywords: ["workspace", "project", "repo", "repository", "switch"],
				run: () => openWorkspaceList({ via: "command" }),
			},
			{
				id: "nav.waitingTerminal",
				// The same words as the key and the button on the board wear,
				// so the three read as one thing.
				title: msg({ message: "Go to the Next Terminal Waiting on You" }),
				section: "navigation",
				icon: BellRingIcon,
				hotkeyId: "GO_TO_WAITING",
				// Keywords are not translated, and this is a Japanese desk: the
				// words actually typed to find this are on the board in
				// Japanese, so they are here too.
				keywords: [
					"waiting",
					"turn",
					"your turn",
					"agent",
					"review",
					"board",
					"あなたの番",
					"返事待ち",
					"ばん",
				],
				run: (ctx) => {
					const board = useBoardCommandsStore.getState();
					if (board.doing.waiting !== null && board.waitingCount === 0) {
						toast.info(i18n._(msg({ message: "Nothing is waiting on you" })));
						return;
					}
					askBoard(ctx, "waiting");
				},
			},
			{
				id: "nav.tidyBoard",
				// The same words as the key and the button on the board wear.
				title: msg({ message: "Tidy the Board" }),
				section: "navigation",
				icon: LayoutGridIcon,
				hotkeyId: "TIDY_BOARD",
				keywords: [
					"tidy",
					"arrange",
					"layout",
					"board",
					"clean up",
					"片づけ",
					"整理",
					"並べ",
				],
				run: (ctx) => askBoard(ctx, "tidy"),
			},
			{
				id: "nav.fitBoard",
				title: msg({ message: "Fit the Board to the Window" }),
				section: "navigation",
				icon: ScanIcon,
				hotkeyId: "FIT_BOARD",
				keywords: [
					"fit",
					"reset",
					"even",
					"board",
					"window",
					"そろえる",
					"合わせる",
				],
				run: (ctx) => askBoard(ctx, "fit"),
			},
			{
				id: "nav.docs",
				title: msg({
					message: "Open documentation",
				}),
				section: "navigation",
				icon: BookOpenIcon,
				keywords: ["docs", "help"],
				run: () => {
					window.open(CANONICAL_URLS.DOCS, "_blank", "noreferrer");
				},
			},
		];

		return commands;
	},
};
