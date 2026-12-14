import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import {
	ResizableHandle,
	ResizablePanel,
	ResizablePanelGroup,
} from "@superset/ui/resizable";
import { cn } from "@superset/ui/utils";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
	Fragment,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { LuPlus } from "react-icons/lu";
import { useHotkey } from "renderer/hotkeys";
import { useBareContentCard } from "renderer/routes/_authenticated/_dashboard/components/ContentCard";
import { useAccessibleWorkspaces } from "renderer/routes/_authenticated/_dashboard/workspaces/hooks/useAccessibleWorkspaces";
import { RowHeightHandle } from "./components/RowHeightHandle";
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

/**
 * Below this a tile is too narrow to work in. It decides two things: how
 * many tiles a row holds before the next one starts a row of its own, and
 * how far a divider can be dragged.
 */
const MIN_TILE_WIDTH = 520;
/** One row fills the screen; more rows scroll rather than squash. */
const MIN_TILE_HEIGHT = 340;

/**
 * How many tiles fit across. Measured rather than guessed, because the
 * dividers need a real number: a panel's smallest size is a percentage of
 * the row, so `MIN_TILE_WIDTH` can only be honoured once the row's width is
 * known. Falls back to the window until the first measurement lands.
 */
function useRowCapacity(ref: React.RefObject<HTMLDivElement | null>) {
	const [size, setSize] = useState<{ width: number; height: number } | null>(
		null,
	);
	useLayoutEffect(() => {
		const box = ref.current;
		if (!box) return;
		setSize({ width: box.clientWidth, height: box.clientHeight });
		const observer = new ResizeObserver(([entry]) => {
			if (entry) {
				setSize({
					width: entry.contentRect.width,
					height: entry.contentRect.height,
				});
			}
		});
		observer.observe(box);
		return () => observer.disconnect();
	}, [ref]);
	const width = size?.width ?? window.innerWidth;
	const height = size?.height ?? window.innerHeight;
	return {
		width,
		height,
		perRow: Math.max(1, Math.floor(width / MIN_TILE_WIDTH)),
	};
}

/**
 * The tiles cut into rows. A row carries where it starts, which is both its
 * identity and how a tile in it finds its place in the whole list.
 */
/** Where the row heights you have set are kept between runs. */
const HEIGHTS_KEY = "side-by-side-row-heights";

function readHeights(): Record<number, number> {
	try {
		const saved = localStorage.getItem(HEIGHTS_KEY);
		if (!saved) return {};
		const parsed: unknown = JSON.parse(saved);
		if (typeof parsed !== "object" || parsed === null) return {};
		return Object.fromEntries(
			Object.entries(parsed as Record<string, unknown>)
				.filter(([, value]) => typeof value === "number" && value > 0)
				.map(([key, value]) => [Number(key), value as number]),
		);
	} catch {
		// Unreadable or shut off: the rows simply share the screen again.
		return {};
	}
}

function chunk<T>(items: readonly T[], size: number) {
	const rows: { start: number; items: T[] }[] = [];
	for (let at = 0; at < items.length; at += size) {
		rows.push({ start: at, items: items.slice(at, at + size) });
	}
	return rows;
}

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
	const boxRef = useRef<HTMLDivElement>(null);
	const { width, height, perRow } = useRowCapacity(boxRef);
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

	const rows = useMemo(() => chunk(tiles, perRow), [tiles, perRow]);
	// A row you have sized keeps that height in pixels, and the screen
	// scrolls past it. Rows you have not touched share the screen, so the
	// first thing you see still fills it.
	const [heights, setHeights] = useState<Record<number, number>>(readHeights);
	useEffect(() => {
		try {
			localStorage.setItem(HEIGHTS_KEY, JSON.stringify(heights));
		} catch {
			// A browser with storage shut off still resizes; it just forgets.
		}
	}, [heights]);
	const evenHeight = Math.max(
		MIN_TILE_HEIGHT,
		Math.floor(height / Math.max(1, rows.length)),
	);
	const heightOf = (row: { start: number }) => heights[row.start] ?? evenHeight;

	// One row: the tiles across it, with a divider between each pair. The
	// divider's reach is `MIN_TILE_WIDTH` — a tile can be made narrow, never
	// unusable.
	const rowBody = (row: { start: number; items: (string | null)[] }) => (
		<ResizablePanelGroup
			direction="horizontal"
			// Saved per row, so widths survive a reload.
			autoSaveId={`side-by-side-row-${row.start}`}
			className="min-h-0 flex-1"
		>
			{row.items.map((id, inRow) => {
				const index = row.start + inRow;
				return (
					<Fragment key={`${id ?? "empty"}-${index}`}>
						{inRow > 0 && (
							<ResizableHandle
								withHandle
								aria-label={t({ message: "Resize sides" })}
							/>
						)}
						<ResizablePanel
							id={`tile-${index}`}
							order={inRow}
							// A row only ever holds tiles that fit at their smallest,
							// so this is normally the one that applies. The cap is for
							// the exact fit, where equal shares are already the
							// smallest and the divider would have nowhere to go.
							minSize={Math.min(
								(MIN_TILE_WIDTH / width) * 100,
								95 / row.items.length,
							)}
							className="min-w-0 bg-background"
						>
							{tileAt(index)}
						</ResizablePanel>
					</Fragment>
				);
			})}
		</ResizablePanelGroup>
	);

	return (
		<div
			ref={boxRef}
			className="flex h-full min-h-0 w-full min-w-0 grow flex-col gap-px overflow-y-auto bg-border"
		>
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
			) : rows.length === 1 ? (
				<div className="flex min-h-0 flex-1">{rowBody(rows[0])}</div>
			) : (
				rows.map((row, at) => {
					// The last row takes whatever is left, so a screen with room
					// to spare is never half empty. Above it, each row holds the
					// height you gave it and the screen scrolls to reach the rest.
					const isLast = at === rows.length - 1;
					return (
						<Fragment key={`row-${row.start}`}>
							<div
								className={cn("flex", isLast ? "grow" : "shrink-0")}
								style={
									isLast
										? { minHeight: `${MIN_TILE_HEIGHT}px` }
										: { height: `${heightOf(row)}px` }
								}
							>
								{rowBody(row)}
							</div>
							{!isLast && (
								<RowHeightHandle
									height={heightOf(row)}
									minHeight={MIN_TILE_HEIGHT}
									onHeight={(next) =>
										setHeights((current) => ({
											...current,
											[row.start]: next,
										}))
									}
								/>
							)}
						</Fragment>
					);
				})
			)}
		</div>
	);
}
