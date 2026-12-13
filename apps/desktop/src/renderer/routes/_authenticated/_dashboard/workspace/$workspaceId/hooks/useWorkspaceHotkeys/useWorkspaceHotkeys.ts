import type { CreatePaneInput } from "@superset/panes";
import {
	type FocusDirection,
	getPaneParentDirection,
	getSpatialNeighborPaneId,
	type PaneRegistry,
	type WorkspaceProps,
	type WorkspaceStore,
} from "@superset/panes";
import { useCallback, useMemo, useRef } from "react";
import type { Options as HotkeyOptions } from "react-hotkeys-hook";
import { type HotkeyId, useHotkey } from "renderer/hotkeys";
import type { TerminalPresetRow } from "renderer/routes/_authenticated/providers/CollectionsProvider/dashboardSidebarLocal";
import type { StoreApi } from "zustand";
import {
	createRightPane,
	type RightPaneKind,
} from "../../components/RightPaneNewTab";
import {
	type BrowserPaneData,
	type DesktopPaneData,
	type MobilePaneData,
	NEW_TAB_PANE_KIND,
	type PaneTarget,
	type PaneViewerData,
	type TerminalPaneData,
} from "../../types";
import { cycleActiveTab } from "../../utils/cycleActiveTab";
import { replaceNewTabPane } from "../../utils/replaceNewTabPane";
import { useDefaultBrowserUrl } from "../useDefaultBrowserUrl";
import type { TerminalLauncher } from "../useTerminalLauncher";

/**
 * A workspace hotkey only fires for the view that has focus. The
 * side-by-side screen mounts two workspace views at once, and without this
 * every one of these would fire in both — one Cmd+D would split both sides.
 */
function useViewHotkey(
	enabled: boolean,
	id: HotkeyId,
	callback: (event: KeyboardEvent) => void,
	options?: HotkeyOptions,
) {
	return useHotkey(id, callback, { ...options, enabled });
}

export function useWorkspaceHotkeys({
	store,
	viewer,
	matchedPresets,
	executePreset,
	addTerminalTab,
	openChangesPane,
	paneRegistry,
	launcher,
	getCloseTarget,
	isSandbox,
	isMobilePaneEnabled,
	enabled,
}: {
	store: StoreApi<WorkspaceStore<PaneViewerData>>;
	viewer: PaneTarget;
	matchedPresets: TerminalPresetRow[];
	executePreset: (preset: TerminalPresetRow) => void | Promise<void>;
	addTerminalTab: () => Promise<void>;
	openChangesPane: () => void;
	paneRegistry: PaneRegistry<PaneViewerData>;
	launcher: TerminalLauncher;
	isSandbox: boolean;
	isMobilePaneEnabled: boolean;
	/** False for a workspace view that is on screen but not the focused one. */
	enabled: boolean;
	getCloseTarget: () => {
		store: StoreApi<WorkspaceStore<PaneViewerData>>;
		onBeforeCloseTab?: WorkspaceProps<PaneViewerData>["onBeforeCloseTab"];
	};
}) {
	const defaultBrowserUrl = useDefaultBrowserUrl();
	const visiblePresets = useMemo(
		() => matchedPresets.filter((preset) => preset.pinnedToBar !== false),
		[matchedPresets],
	);

	// --- Tab creation ---

	const replaceFocusedNewTab = (kind: RightPaneKind): boolean => {
		const target = getCloseTarget().store;
		const active = target.getState().getActivePane();
		if (active?.pane.kind !== NEW_TAB_PANE_KIND) return false;
		replaceNewTabPane(
			target,
			{ tabId: active.tabId, paneId: active.pane.id },
			createRightPane(kind, {
				mintTerminalId: launcher.mint,
				browserUrl: defaultBrowserUrl,
			}),
		);
		return true;
	};

	useViewHotkey(enabled, "NEW_GROUP", async () => {
		if (replaceFocusedNewTab("terminal")) return;
		await addTerminalTab();
	});

	useViewHotkey(enabled, "NEW_BROWSER", () => {
		if (replaceFocusedNewTab("browser")) return;
		viewer.reveal();
		viewer.store.getState().addTab({
			panes: [
				{
					kind: "browser",
					data: {
						url: defaultBrowserUrl,
					} as BrowserPaneData,
				},
			],
		});
	});

	useViewHotkey(enabled, "OPEN_DIFF_VIEWER", () => {
		if (replaceFocusedNewTab("diff")) return;
		openChangesPane();
	});

	// --- Tab management ---

	const isClosingPaneRef = useRef(false);
	useViewHotkey(enabled, "CLOSE_PANE", async () => {
		if (isClosingPaneRef.current) return;
		isClosingPaneRef.current = true;
		try {
			const state = getCloseTarget().store.getState();
			const active = state.getActivePane();
			if (!active) return;
			const definition = paneRegistry[active.pane.kind];
			if (definition?.onBeforeClose) {
				const allowed = await definition.onBeforeClose(active.pane);
				if (!allowed) return;
			}
			state.closePane({ tabId: active.tabId, paneId: active.pane.id });
		} finally {
			isClosingPaneRef.current = false;
		}
	});

	const isClosingTabRef = useRef(false);
	useViewHotkey(enabled, "CLOSE_TAB", async () => {
		if (isClosingTabRef.current) return;
		isClosingTabRef.current = true;
		try {
			const { store: targetStore, onBeforeCloseTab } = getCloseTarget();
			const state = targetStore.getState();
			const tab = state.getActiveTab();
			if (!tab) return;
			if (onBeforeCloseTab) {
				const allowed = await onBeforeCloseTab(tab);
				if (!allowed) return;
			}
			state.removeTab(tab.id);
		} finally {
			isClosingTabRef.current = false;
		}
	});

	useViewHotkey(enabled, "PREV_TAB", () => cycleActiveTab(store, -1));
	useViewHotkey(enabled, "NEXT_TAB", () => cycleActiveTab(store, 1));
	useViewHotkey(enabled, "PREV_TAB_ALT", () => cycleActiveTab(store, -1));
	useViewHotkey(enabled, "NEXT_TAB_ALT", () => cycleActiveTab(store, 1));

	const switchToTab = useCallback(
		(index: number) => {
			const state = store.getState();
			const tab = state.tabs[index];
			if (tab) state.setActiveTab(tab.id);
		},
		[store],
	);

	useViewHotkey(enabled, "JUMP_TO_TAB_1", () => switchToTab(0));
	useViewHotkey(enabled, "JUMP_TO_TAB_2", () => switchToTab(1));
	useViewHotkey(enabled, "JUMP_TO_TAB_3", () => switchToTab(2));
	useViewHotkey(enabled, "JUMP_TO_TAB_4", () => switchToTab(3));
	useViewHotkey(enabled, "JUMP_TO_TAB_5", () => switchToTab(4));
	useViewHotkey(enabled, "JUMP_TO_TAB_6", () => switchToTab(5));
	useViewHotkey(enabled, "JUMP_TO_TAB_7", () => switchToTab(6));
	useViewHotkey(enabled, "JUMP_TO_TAB_8", () => switchToTab(7));
	useViewHotkey(enabled, "JUMP_TO_TAB_9", () => switchToTab(8));

	// --- Pane management ---

	const moveFocusDirectional = useCallback(
		(dir: FocusDirection) => {
			const state = store.getState();
			const tab = state.getActiveTab();
			if (!tab || !tab.activePaneId) return;
			const neighbor = getSpatialNeighborPaneId(
				tab.layout,
				tab.activePaneId,
				dir,
			);
			if (neighbor) state.setActivePane({ tabId: tab.id, paneId: neighbor });
		},
		[store],
	);

	useViewHotkey(enabled, "FOCUS_PANE_LEFT", () => moveFocusDirectional("left"));
	useViewHotkey(enabled, "FOCUS_PANE_RIGHT", () =>
		moveFocusDirectional("right"),
	);
	useViewHotkey(enabled, "FOCUS_PANE_UP", () => moveFocusDirectional("up"));
	useViewHotkey(enabled, "FOCUS_PANE_DOWN", () => moveFocusDirectional("down"));

	useViewHotkey(enabled, "SPLIT_AUTO", () => {
		const state = store.getState();
		const active = state.getActivePane();
		if (!active) return;
		const tab = state.getActiveTab();
		const parentDirection = tab
			? getPaneParentDirection(tab.layout, active.pane.id)
			: null;
		const position = parentDirection === "horizontal" ? "bottom" : "right";
		state.splitPane({
			tabId: active.tabId,
			paneId: active.pane.id,
			position,
			newPane: {
				kind: "terminal",
				data: {
					terminalId: launcher.mint(),
					createOnAttach: true,
				} as TerminalPaneData,
			},
		});
	});

	useViewHotkey(enabled, "SPLIT_RIGHT", () => {
		const state = store.getState();
		const active = state.getActivePane();
		if (!active) return;
		state.splitPane({
			tabId: active.tabId,
			paneId: active.pane.id,
			position: "right",
			newPane: {
				kind: "terminal",
				data: {
					terminalId: launcher.mint(),
					createOnAttach: true,
				} as TerminalPaneData,
			},
		});
	});

	useViewHotkey(enabled, "SPLIT_DOWN", () => {
		const state = store.getState();
		const active = state.getActivePane();
		if (!active) return;
		state.splitPane({
			tabId: active.tabId,
			paneId: active.pane.id,
			position: "bottom",
			newPane: {
				kind: "terminal",
				data: {
					terminalId: launcher.mint(),
					createOnAttach: true,
				} as TerminalPaneData,
			},
		});
	});

	const splitWithViewerPane = useCallback(
		(newPane: CreatePaneInput<PaneViewerData>) => {
			if (viewer.store !== store) {
				viewer.reveal();
				viewer.store.getState().openPane({ pane: newPane });
				return;
			}
			const state = store.getState();
			const active = state.getActivePane();
			if (!active) return;
			state.splitPane({
				tabId: active.tabId,
				paneId: active.pane.id,
				position: "right",
				newPane,
			});
		},
		[store, viewer],
	);

	useViewHotkey(
		enabled,
		"SPLIT_WITH_DESKTOP",
		() =>
			splitWithViewerPane({
				kind: "desktop",
				data: { kind: "desktop" } as DesktopPaneData,
			}),
		{ enabled: isSandbox },
	);

	useViewHotkey(
		enabled,
		"SPLIT_WITH_MOBILE",
		() =>
			splitWithViewerPane({
				kind: "mobile",
				data: { kind: "mobile" } as MobilePaneData,
			}),
		{ enabled: isMobilePaneEnabled },
	);

	useViewHotkey(enabled, "SPLIT_WITH_BROWSER", () =>
		splitWithViewerPane({
			kind: "browser",
			data: { url: defaultBrowserUrl } as BrowserPaneData,
		}),
	);

	useViewHotkey(enabled, "EQUALIZE_PANE_SPLITS", () => {
		const state = store.getState();
		const tab = state.getActiveTab();
		if (!tab) return;
		state.equalizeTab({ tabId: tab.id });
	});

	// --- Preset hotkeys ---

	const openPresetByIndex = useCallback(
		(index: number) => {
			const preset = visiblePresets[index];
			if (preset) executePreset(preset);
		},
		[visiblePresets, executePreset],
	);

	useViewHotkey(enabled, "OPEN_PRESET_1", () => openPresetByIndex(0));
	useViewHotkey(enabled, "OPEN_PRESET_2", () => openPresetByIndex(1));
	useViewHotkey(enabled, "OPEN_PRESET_3", () => openPresetByIndex(2));
	useViewHotkey(enabled, "OPEN_PRESET_4", () => openPresetByIndex(3));
	useViewHotkey(enabled, "OPEN_PRESET_5", () => openPresetByIndex(4));
	useViewHotkey(enabled, "OPEN_PRESET_6", () => openPresetByIndex(5));
	useViewHotkey(enabled, "OPEN_PRESET_7", () => openPresetByIndex(6));
	useViewHotkey(enabled, "OPEN_PRESET_8", () => openPresetByIndex(7));
	useViewHotkey(enabled, "OPEN_PRESET_9", () => openPresetByIndex(8));
}
