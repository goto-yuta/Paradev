import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import {
	ResizableHandle,
	ResizablePanel,
	ResizablePanelGroup,
} from "@superset/ui/resizable";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { LuPlus } from "react-icons/lu";
import { useHotkey } from "renderer/hotkeys";
import { useBareContentCard } from "renderer/routes/_authenticated/_dashboard/components/ContentCard";
import { useAccessibleWorkspaces } from "renderer/routes/_authenticated/_dashboard/workspaces/hooks/useAccessibleWorkspaces";
import { SideBySideTile } from "./components/SideBySideTile";
import {
	MAX_TILES,
	parseTileIds,
	serializeTileIds,
	withTileAdded,
	withTileAddedAfter,
	withTileAt,
	withTileRemoved,
} from "./utils/tileIds";

export const Route = createFileRoute(
	"/_authenticated/_dashboard/side-by-side/",
)({
	component: SideBySidePage,
	validateSearch: (
		raw: Record<string, unknown>,
	): { ids?: string; left?: string; right?: string } => ({
		ids: typeof raw.ids === "string" ? raw.ids : undefined,
		// The screen used to hold exactly two. Router history is replayed at
		// boot, so an old entry still has to open.
		left: typeof raw.left === "string" ? raw.left : undefined,
		right: typeof raw.right === "string" ? raw.right : undefined,
	}),
});

/** Below this a tile is too narrow to work in, so the row wraps instead. */
const MIN_TILE_WIDTH = 520;
/** One row fills the screen; more rows scroll rather than squash. */
const MIN_TILE_HEIGHT = 340;

/**
 * Several workspaces at once. A split inside one workspace can only ever
 * show that workspace's worktree, so watching more than one repository at a
 * time has to happen a level up — here, where every tile is a whole
 * workspace view with its own tabs and its own splits.
 */
function SideBySidePage() {
	const { t } = useLingui();
	const navigate = useNavigate();
	const search = Route.useSearch();
	const { all } = useAccessibleWorkspaces();
	// Shortcuts are global, so exactly one tile answers them. The tile you
	// last touched is that tile; a split lands where you are looking.
	const [focusedIndex, setFocusedIndex] = useState(0);
	useBareContentCard();

	const tiles = useMemo(() => {
		const fromIds = parseTileIds(search.ids);
		if (fromIds.length > 0) return fromIds;
		const legacy = [search.left ?? null, search.right ?? null];
		return legacy.some((id) => id !== null) ? legacy : [null, null];
	}, [search.ids, search.left, search.right]);

	const choices = useMemo(
		() =>
			all
				.filter((workspace) => workspace.archivedAt === null)
				.slice()
				.sort(
					(a, b) =>
						(b.lastAgentEventAt ?? b.createdAt.getTime()) -
						(a.lastAgentEventAt ?? a.createdAt.getTime()),
				),
		[all],
	);

	const setTiles = (next: (string | null)[]) => {
		void navigate({
			to: "/side-by-side",
			search: { ids: serializeTileIds(next) },
			replace: true,
		});
	};

	// The same key that brought you here adds one more half, beside the one
	// you are working in. The empty tile starts out focused, so the sentence
	// box has the caret and you can simply type.
	useHotkey("SPLIT_WITH_NEW_PROJECT", () => {
		if (tiles.length >= MAX_TILES) return;
		const at = Math.min(focusedIndex, tiles.length - 1);
		setTiles(withTileAddedAfter(tiles, at));
		setFocusedIndex(at + 1);
	});

	const tileAt = (index: number) => (
		<SideBySideTile
			workspaceId={tiles[index] ?? null}
			hasFocus={focusedIndex === index}
			onTakeFocus={() => setFocusedIndex(index)}
			choices={choices}
			onPick={(workspaceId) => setTiles(withTileAt(tiles, index, workspaceId))}
			canAdd={tiles.length < MAX_TILES}
			onAdd={() => setTiles(withTileAddedAfter(tiles, index))}
			onRemove={() => {
				setTiles(withTileRemoved(tiles, index));
				setFocusedIndex((focused) => (focused > index ? focused - 1 : focused));
			}}
		/>
	);

	return (
		<div className="flex h-full min-h-0 w-full min-w-0 grow flex-col">
			{tiles.length === 0 ? (
				<div className="flex flex-1 flex-col items-center justify-center gap-3 text-muted-foreground text-sm">
					<Trans>No tiles. Add one to get started.</Trans>
					<Button
						type="button"
						size="sm"
						onClick={() => setTiles(withTileAdded(tiles))}
					>
						<LuPlus aria-hidden="true" />
						<Trans>Add a tile</Trans>
					</Button>
				</div>
			) : tiles.length === 1 ? (
				<div className="min-h-0 flex-1">{tileAt(0)}</div>
			) : tiles.length === 2 ? (
				// Two is the case worth dragging: the divider is the whole point
				// when you are weighing one against the other.
				<ResizablePanelGroup
					direction="horizontal"
					autoSaveId="side-by-side"
					className="min-h-0 flex-1"
				>
					<ResizablePanel defaultSize={50} minSize={20}>
						{tileAt(0)}
					</ResizablePanel>
					<ResizableHandle
						withHandle
						aria-label={t({ message: "Resize sides" })}
					/>
					<ResizablePanel defaultSize={50} minSize={20}>
						{tileAt(1)}
					</ResizablePanel>
				</ResizablePanelGroup>
			) : (
				// Past two, a row across would leave every tile unusably narrow,
				// so the tiles wrap. Wrapping with flex rather than a grid on
				// purpose: a grid keeps its columns, so three tiles in a
				// two-column screen leave a quarter of it empty. Here the last
				// row's tiles grow into whatever is left, and the rows share the
				// height — nothing on screen goes unused. Only when even the
				// smallest usable size does not fit does the screen scroll.
				<div className="flex min-h-0 flex-1 flex-wrap content-stretch gap-px overflow-y-auto bg-border">
					{tiles.map((id, index) => (
						<div
							// A tile's place in the row is its identity: two empty ones
							// are not the same tile.
							key={`${id ?? "empty"}-${index}`}
							className="flex min-w-0 grow bg-background"
							style={{
								flexBasis: `${MIN_TILE_WIDTH}px`,
								minHeight: `${MIN_TILE_HEIGHT}px`,
							}}
						>
							{tileAt(index)}
						</div>
					))}
				</div>
			)}
		</div>
	);
}
