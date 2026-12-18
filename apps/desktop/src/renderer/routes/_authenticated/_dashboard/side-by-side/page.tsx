import { Trans } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import {
	ContextMenu,
	ContextMenuContent,
	ContextMenuItem,
	ContextMenuTrigger,
} from "@superset/ui/context-menu";
import { cn } from "@superset/ui/utils";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
	Fragment,
	useCallback,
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
import { BoardSizeControls } from "./components/BoardSizeControls";
import { SideBySideTile } from "./components/SideBySideTile";
import { StretchHandle } from "./components/StretchHandle";
import { useBoardCanvas } from "./hooks/useBoardCanvas";
import { readLastTiles, writeLastTiles } from "./utils/lastTiles";
import {
	MAX_TILES,
	parseTileIds,
	serializeTileIds,
	withTileAdded,
	withTileAddedAfter,
	withTileAt,
	withTileMoved,
	withTileRemoved,
} from "./utils/tileIds";
import { tileWidthKey, withTilePlaceKeys } from "./utils/tileWidthKeys";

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
/** A row never shrinks below this, however short the window is. */
const MIN_TILE_HEIGHT = 340;
/** The gap under a row plus the edge that sits in it. */
const ROW_CHROME = 2;
/** The edge that follows every tile across a row. One line wide. */
const SIDE_EDGE = 1;
/** One press of grow or shrink. Enough to see, small enough to aim. */
const BOARD_STEP = 120;

/**
 * The window, as the board needs to know it: how many tiles fit across, and
 * how tall one screenful is.
 *
 * The board reads like a page rather than a dashboard — a row you have not
 * sized is a whole screenful tall, and the next row waits below the fold.
 * So the height is measured for the same reason the width is: it is the
 * size rows are born with, not a limit on them.
 */
function useScreenful(ref: React.RefObject<HTMLDivElement | null>) {
	const [box, setBox] = useState<{ width: number; height: number } | null>(
		null,
	);
	useLayoutEffect(() => {
		const node = ref.current;
		if (!node) return;
		setBox({ width: node.clientWidth, height: node.clientHeight });
		const observer = new ResizeObserver(([entry]) => {
			if (entry)
				setBox({
					width: entry.contentRect.width,
					height: entry.contentRect.height,
				});
		});
		observer.observe(node);
		return () => observer.disconnect();
	}, [ref]);
	const width = box?.width ?? window.innerWidth;
	const height = box?.height ?? window.innerHeight;
	return {
		boxWidth: Math.round(width),
		boxHeight: Math.round(height),
		perRow: Math.max(1, Math.floor(width / MIN_TILE_WIDTH)),
		// Less the gap and the edge, so a single row lands exactly on the
		// window instead of handing you a scrollbar for two stray pixels.
		rowHeight: Math.max(MIN_TILE_HEIGHT, Math.round(height) - ROW_CHROME),
	};
}

/** Where the sizes you have set are kept between runs. */
const HEIGHTS_KEY = "side-by-side-row-heights";
const WIDTHS_KEY = "side-by-side-tile-widths";

function readSizes(key: string): Record<string, number> {
	try {
		const saved = localStorage.getItem(key);
		if (!saved) return {};
		const parsed: unknown = JSON.parse(saved);
		if (typeof parsed !== "object" || parsed === null) return {};
		return Object.fromEntries(
			Object.entries(parsed as Record<string, unknown>).filter(
				([, value]) => typeof value === "number" && value > 0,
			) as [string, number][],
		);
	} catch {
		// Unreadable or shut off: every row is a screenful again, and the
		// tiles across it share the width. Nothing is lost but your dragging.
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
	const navigate = useNavigate();
	const search = Route.useSearch();
	// `status` asks each host what its agents are doing — one query per host,
	// not one per tile. Without it the rows come back permanently idle, which
	// is what a board of tiles that never lit up was: the frames were right
	// and the state behind them was never fetched. Diff totals stay off; the
	// board shows no churn numbers.
	const { all } = useAccessibleWorkspaces({ liveState: "status" });
	// Shortcuts are global, so exactly one tile answers them. The tile you
	// last touched is that tile; a split lands where you are looking.
	const [focusedIndex, setFocusedIndex] = useState(0);
	const boxRef = useRef<HTMLDivElement>(null);
	const contentRef = useRef<HTMLDivElement>(null);
	const { boxWidth, boxHeight, perRow, rowHeight } = useScreenful(boxRef);
	// Sizing the board and drawing it are two different things: the keys and
	// the edges above give the tiles their room, and this draws whatever they
	// came to, at whatever size you can see it at.
	const canvas = useBoardCanvas({ viewport: boxRef, content: contentRef });
	useBareContentCard();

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

	const tiles = useMemo(() => {
		const fromIds = parseTileIds(search.ids);
		if (fromIds.length > 0) return fromIds;
		const legacy = [search.left ?? null, search.right ?? null];
		if (legacy.some((id) => id !== null)) return legacy;
		// The address says nothing — opened from the rail, or the app was
		// started again, which is the same thing from here. Pick the board
		// back up where it was left rather than handing over an empty one.
		const remembered = parseTileIds(readLastTiles() ?? undefined);
		if (remembered.some((id) => id !== null)) return remembered;
		// Nothing was left either. An empty board is a dead end — no pane to
		// split, no terminal to type in, nothing the keys can act on — so it
		// opens holding the workspace you were last in, the way the key that
		// brings you here does.
		return [choices[0]?.id ?? null, null];
	}, [search.ids, search.left, search.right, choices[0]?.id]);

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

	/**
	 * A tile being carried to another place on the board, and the edge it
	 * would land against.
	 *
	 * The rows are read off the order of the tiles, so this is the whole of
	 * "take this one out of that row": move it past the end of its row and
	 * it lands on the next one — alone, if nothing follows it.
	 */
	const [carrying, setCarrying] = useState<number | null>(null);
	const [landing, setLanding] = useState<{
		index: number;
		side: "left" | "right";
	} | null>(null);

	const dropCarried = () => {
		if (carrying === null || landing === null) {
			setCarrying(null);
			setLanding(null);
			return;
		}
		// Where it goes in the list once it has been lifted out: dropping on
		// the right half of a tile means after that tile, and lifting the
		// carried one out first shifts everything past it down by one.
		const against = landing.side === "left" ? landing.index : landing.index + 1;
		const to = against > carrying ? against - 1 : against;
		setTiles(withTileMoved(tiles, carrying, to));
		setFocusedIndex(to);
		setCarrying(null);
		setLanding(null);
	};

	/**
	 * The tile the workspace keys act on.
	 *
	 * Focus and the keys part company here. An empty tile holds the caret —
	 * it has a sentence box to type into — but it has no panes, no tabs and
	 * no terminal, so a split or a close pressed while it is focused would
	 * fall on the floor and read as a broken key. The keys go to the first
	 * tile that can answer them instead, while the ring stays where you are
	 * actually working.
	 */
	const workingIndex =
		tiles[focusedIndex] != null
			? focusedIndex
			: tiles.findIndex((id) => id !== null);

	const tileAt = (index: number) => (
		<SideBySideTile
			workspaceId={tiles[index] ?? null}
			hasFocus={focusedIndex === index}
			hasKeyboard={workingIndex === index}
			onTakeFocus={() => setFocusedIndex(index)}
			choices={choices}
			onPick={(workspaceId) => setTiles(withTileAt(tiles, index, workspaceId))}
			canAdd={tiles.length < MAX_TILES}
			onAdd={() => setTiles(withTileAddedAfter(tiles, index))}
			onRemove={() => {
				setTiles(withTileRemoved(tiles, index));
				setFocusedIndex((focused) => (focused > index ? focused - 1 : focused));
			}}
			isCarried={carrying === index}
			landingSide={
				carrying !== null && landing?.index === index ? landing.side : null
			}
			onCarry={() => setCarrying(index)}
			onMoveBy={(step) => {
				const to = index + step;
				if (to < 0 || to >= tiles.length) return;
				setTiles(withTileMoved(tiles, index, to));
				setFocusedIndex(to);
			}}
			onCarryOver={(side) => setLanding({ index, side })}
			onCarryEnd={() => {
				setCarrying(null);
				setLanding(null);
			}}
			onDropCarried={dropCarried}
		/>
	);

	/**
	 * Start something on the canvas beside the board.
	 *
	 * It lays down an empty tile and gives it the caret — which is the
	 * sentence box, the same one the "Now" screen opens with: say what you
	 * want and it finds the project, or pick one, or make a new one from
	 * that picker. Asking which project first, in a window over the board,
	 * would be asking the one question the box was built to stop asking.
	 */
	const startOnCanvas = () => {
		if (tiles.length >= MAX_TILES) return;
		setTiles(withTileAdded(tiles));
		setFocusedIndex(tiles.length);
	};

	const rows = useMemo(() => chunk(tiles, perRow), [tiles, perRow]);
	// A row you have sized keeps that height in pixels. One you have not is a
	// screenful tall, so the top of the board fills the window and the rest
	// is reached by scrolling — never by squashing what is already there.
	const [heights, setHeights] = useState(() => readSizes(HEIGHTS_KEY));
	const [widths, setWidths] = useState(() =>
		withTilePlaceKeys(readSizes(WIDTHS_KEY)),
	);
	/**
	 * Which project each tile is showing — the name under which its width is
	 * kept. A tile whose workspace is not on this device, or not yet picked,
	 * has none, and falls back to its place on the board.
	 */
	const widthKeyAt = useCallback(
		(index: number) => {
			const id = tiles[index] ?? null;
			const project =
				id === null
					? null
					: (choices.find((candidate) => candidate.id === id)?.projectId ??
						null);
			return tileWidthKey({ projectId: project, index });
		},
		[tiles, choices],
	);
	useEffect(() => {
		try {
			localStorage.setItem(HEIGHTS_KEY, JSON.stringify(heights));
			localStorage.setItem(WIDTHS_KEY, JSON.stringify(widths));
		} catch {
			// A browser with storage shut off still resizes; it just forgets.
		}
	}, [heights, widths]);
	// Left behind for the rail: what was standing on the board when you went
	// somewhere else.
	useEffect(() => {
		writeLastTiles(serializeTileIds(tiles));
	}, [tiles]);

	/**
	 * Grow or shrink the whole board in one stroke.
	 *
	 * Dragging an edge is for one tile at a time, and wanting more room is
	 * usually not about one tile — it is the board that is too tight. So
	 * these give every row and every tile the same step: the same place
	 * dragging every edge by hand would have reached.
	 *
	 * A row or tile you have never dragged has no size of its own, so it is
	 * asked what it currently works out to — a screenful tall, and the
	 * window divided between the tiles across it — and the step is added
	 * to that. Nothing jumps on the first press.
	 */
	const stretchBoard = (by: number) => {
		setHeights((current) => {
			const next = { ...current };
			for (const row of rows) {
				next[row.start] = Math.max(
					MIN_TILE_HEIGHT,
					(current[row.start] ?? rowHeight) + by,
				);
			}
			return next;
		});
		setWidths((current) => {
			const next = { ...current };
			for (const row of rows) {
				const shared = Math.floor(boxWidth / row.items.length) - 1;
				for (let inRow = 0; inRow < row.items.length; inRow += 1) {
					const key = widthKeyAt(row.start + inRow);
					next[key] = Math.max(
						MIN_TILE_WIDTH,
						(current[key] ?? Math.max(MIN_TILE_WIDTH, shared)) + by,
					);
				}
			}
			return next;
		});
	};

	// Back to the beginning: no row or tile carries a size, so the board is
	// a screenful again and the tiles share the width.
	const fitBoard = () => {
		setHeights({});
		setWidths({});
	};
	const isStretched =
		Object.keys(heights).length > 0 || Object.keys(widths).length > 0;

	/**
	 * How wide the board itself is.
	 *
	 * Normally the window's width: the board is laid out at the window's
	 * size so that drawing it smaller never rearranges it. But a tile
	 * dragged past the edge makes its row wider than that, and the row is
	 * what you see — so the board has to be as wide as its widest row, or
	 * its surface stops short and the row sticks out over bare canvas.
	 *
	 * A tile nobody has dragged shares what is left and can be pressed down
	 * to `MIN_TILE_WIDTH`, which is as narrow as it can be made; that is
	 * what it contributes here.
	 */
	const boardWidth = useMemo(() => {
		// One tile is drawn on its own, without rows or edges, and simply
		// fills the window whatever width it has been given elsewhere.
		if (tiles.length <= 1) return boxWidth;
		const widest = rows.reduce((wide, row) => {
			const needed = row.items.reduce(
				(sum, _item, inRow) =>
					sum +
					(widths[widthKeyAt(row.start + inRow)] ?? MIN_TILE_WIDTH) +
					SIDE_EDGE,
				0,
			);
			return Math.max(wide, needed);
		}, 0);
		return Math.max(boxWidth, Math.ceil(widest));
	}, [rows, widths, boxWidth, tiles.length, widthKeyAt]);

	useHotkey("GROW_BOARD", () => stretchBoard(BOARD_STEP));
	useHotkey("SHRINK_BOARD", () => stretchBoard(-BOARD_STEP));
	useHotkey("FIT_BOARD", fitBoard);
	useHotkey("ZOOM_BOARD_IN", canvas.zoomIn);
	useHotkey("ZOOM_BOARD_OUT", canvas.zoomOut);
	useHotkey("ZOOM_BOARD_FIT", canvas.fitWhole);

	// One row: the tiles across it, each with an edge you can drag. The ones
	// you have not touched divide what is left between them; past the
	// window's width the board scrolls sideways.
	const rowBody = (row: { start: number; items: (string | null)[] }) => (
		<div className="flex min-h-0 min-w-full grow">
			{row.items.map((id, inRow) => {
				const index = row.start + inRow;
				const key = widthKeyAt(index);
				const set = widths[key];
				return (
					<Fragment key={`${id ?? "empty"}-${index}`}>
						<div
							className={cn(
								"flex min-h-0 bg-background",
								set ? "shrink-0" : "flex-1",
							)}
							style={
								set
									? { width: `${set}px` }
									: { minWidth: `${MIN_TILE_WIDTH}px` }
							}
						>
							{tileAt(index)}
						</div>
						<StretchHandle
							axis="sides"
							minSize={MIN_TILE_WIDTH}
							scale={canvas.zoom}
							onSize={(next) =>
								setWidths((current) => ({ ...current, [key]: next }))
							}
						/>
					</Fragment>
				);
			})}
		</div>
	);

	return (
		// The strip sits outside what scrolls, so it stays put while the board
		// is sent up and down past it.
		<div className="flex h-full min-h-0 w-full min-w-0 grow flex-col">
			{/* The window onto the board. Beyond the board is canvas — bare
			    while the board is drawn smaller than the window — and a drag
			    there moves the board, so the attribute marks it as such. */}
			<ContextMenu>
				<ContextMenuTrigger asChild>
					<div
						ref={boxRef}
						data-board-canvas=""
						className={cn(
							"min-h-0 w-full min-w-0 grow overflow-auto bg-board-canvas",
							canvas.panning && "cursor-grabbing select-none",
						)}
						{...canvas.viewportHandlers}
					>
						{/* What is scrolled is the board's own size times what it is
						    drawn at. The board inside is scaled from its top left, so
						    scrolling and scaling never have to agree on an origin. */}
						<div
							data-board-canvas=""
							// Drawn around the board rather than on it: a line and a
							// shadow at the window's scale, so the board keeps a visible
							// edge against the canvas however small it is drawn.
							className="shadow-2xl ring-1 ring-border"
							style={{
								width: `${Math.round(canvas.natural.width * canvas.zoom)}px`,
								height: `${Math.round(canvas.natural.height * canvas.zoom)}px`,
							}}
						>
							{/* The right-click handler is a boundary, not a control: it
							    keeps the canvas's menu from opening over the board, and the
							    menus inside the tiles have already had the event by then. */}
							{/* biome-ignore lint/a11y/noStaticElementInteractions: see above — this stops a menu rather than offering one. */}
							<div
								ref={contentRef}
								onContextMenu={(event) => event.stopPropagation()}
								className="flex flex-col gap-px bg-border"
								style={{
									// Laid out at the window's size whatever it is drawn at:
									// that is what keeps the tiles and the terminals from
									// rearranging themselves every time you pull back. Wider
									// only when a row is wider, so the surface reaches the
									// far edge of what is standing on it.
									width: `${boardWidth}px`,
									// And as tall as the rows standing on it. A windowful
									// is the floor only where there are no rows to measure:
									// a single tile and the empty board are told to fill
									// what they are given, so without it they collapse.
									// With rows, the floor would leave a slab of bare board
									// under the last one — which, drawn small, reads as a
									// second background rather than as empty room.
									minHeight: tiles.length <= 1 ? `${boxHeight}px` : undefined,
									transform: `scale(${canvas.zoom})`,
									transformOrigin: "0 0",
								}}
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
								) : (
									rows.map((row) => {
										const set = heights[row.start];
										return (
											<Fragment key={`row-${row.start}`}>
												<div
													className="flex shrink-0"
													style={{ height: `${set ?? rowHeight}px` }}
												>
													{rowBody(row)}
												</div>
												<StretchHandle
													axis="rows"
													minSize={MIN_TILE_HEIGHT}
													scale={canvas.zoom}
													onSize={(next) =>
														setHeights((current) => ({
															...current,
															[row.start]: next,
														}))
													}
												/>
											</Fragment>
										);
									})
								)}
							</div>
						</div>
					</div>
				</ContextMenuTrigger>
				{/* Only the canvas opens this: the board itself keeps its own
				    right-click, so a terminal's menu is still a terminal's. */}
				<ContextMenuContent>
					<ContextMenuItem
						disabled={tiles.length >= MAX_TILES}
						onSelect={startOnCanvas}
					>
						<LuPlus aria-hidden="true" />
						<Trans>Start something here</Trans>
					</ContextMenuItem>
				</ContextMenuContent>
			</ContextMenu>
			<BoardSizeControls
				onGrow={() => stretchBoard(BOARD_STEP)}
				onShrink={() => stretchBoard(-BOARD_STEP)}
				onFit={fitBoard}
				canFit={isStretched}
				canSize={tiles.length > 1}
				zoom={canvas.zoom}
				onZoomIn={canvas.zoomIn}
				onZoomOut={canvas.zoomOut}
				onActualSize={canvas.actualSize}
				onFitWhole={canvas.fitWhole}
			/>
		</div>
	);
}
