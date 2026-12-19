import { msg } from "@lingui/core/macro";
import { i18n } from "@superset/i18n";
import { CANONICAL_URLS } from "@superset/shared/constants";
import { toast } from "@superset/ui/sonner";
import {
	BellRingIcon,
	BookOpenIcon,
	HistoryIcon,
	SettingsIcon,
} from "lucide-react";
import { TbStack2 } from "react-icons/tb";
import { useBoardWaitingStore } from "renderer/stores/board-waiting";
import { type SwitcherOpenedVia, useFrameStackStore } from "../../core/frames";
import type { Command, CommandProvider } from "../../core/types";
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
					const board = useBoardWaitingStore.getState();
					if (board.goTo !== null && board.count === 0) {
						toast.info(i18n._(msg({ message: "Nothing is waiting on you" })));
						return;
					}
					// With the board shut, the ask is remembered and the board
					// does it as soon as it knows what is waiting.
					if (!board.ask()) ctx.navigate("/side-by-side");
				},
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
