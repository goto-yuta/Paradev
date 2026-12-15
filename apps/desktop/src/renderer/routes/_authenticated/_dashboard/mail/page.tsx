import { useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { cn } from "@superset/ui/utils";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { LuExternalLink, LuRotateCw } from "react-icons/lu";
import { useBareContentCard } from "renderer/routes/_authenticated/_dashboard/components/ContentCard";
import { boardOrigin } from "./hooks/useBoardMail";

export const Route = createFileRoute("/_authenticated/_dashboard/mail/")({
	component: MailPage,
	validateSearch: (raw: Record<string, unknown>): { view?: string } => ({
		view: typeof raw.view === "string" ? raw.view : undefined,
	}),
});

/**
 * The mail screen: the kintsuba board's own mail pages, shown in a frame
 * rather than rebuilt here.
 *
 * The board already holds all of it — the 457 drafts, the one-at-a-time desk
 * where a letter is scored out of 100, and what has been sent, bounced and
 * answered. Building a second copy of that in this app would mean two places
 * to fix every time the flow changes, and the one that sends mail must stay
 * single. So this is a window onto it, not a rival.
 *
 * The board is served on this machine, so an iframe is enough; the
 * app's CSP allows `http://127.0.0.1:*` for frames. Nothing here sends
 * anything — sending stays behind the board's own approvals, which only
 * answer to the local machine.
 */
const VIEWS = [
	{ id: "drafts", path: "/drafts" },
	{ id: "craft", path: "/craft" },
	{ id: "status", path: "/mail" },
] as const;

type ViewId = (typeof VIEWS)[number]["id"];

function isViewId(raw: string | undefined): raw is ViewId {
	return VIEWS.some((view) => view.id === raw);
}

function MailPage() {
	useBareContentCard();
	const { t } = useLingui();
	const search = Route.useSearch();
	const navigate = Route.useNavigate();
	const view: ViewId = isViewId(search.view) ? search.view : "drafts";
	// Bumping this remounts the frame, which is the only way to reload a
	// cross-origin one from here.
	const [reloads, setReloads] = useState(0);
	const origin = boardOrigin();
	const path = VIEWS.find((one) => one.id === view)?.path ?? "/drafts";
	const url = `${origin}${path}`;
	const labels: Record<ViewId, string> = {
		drafts: t({ message: "Drafts" }),
		craft: t({ message: "One at a time" }),
		status: t({ message: "Status" }),
	};

	return (
		<div className="flex h-full min-h-0 w-full min-w-0 flex-col">
			<div className="flex h-9 shrink-0 items-center gap-1 border-border border-b bg-shell-frame px-2">
				{VIEWS.map((one) => (
					<button
						key={one.id}
						type="button"
						onClick={() => navigate({ search: { view: one.id } })}
						className={cn(
							"rounded-md px-2 py-1 text-xs transition-colors",
							one.id === view
								? "bg-fill-selected text-foreground"
								: "text-muted-foreground hover:bg-fill-hover hover:text-foreground",
						)}
					>
						{labels[one.id]}
					</button>
				))}
				<span className="grow" />
				<Button
					type="button"
					size="icon-sm"
					variant="ghost"
					aria-label={t({ message: "Reload" })}
					onClick={() => setReloads((count) => count + 1)}
				>
					<LuRotateCw aria-hidden="true" />
				</Button>
				<Button
					type="button"
					size="icon-sm"
					variant="ghost"
					aria-label={t({ message: "Open in browser" })}
					onClick={() => window.open(url, "_blank", "noopener")}
				>
					<LuExternalLink aria-hidden="true" />
				</Button>
			</div>
			<iframe
				key={`${url}-${reloads}`}
				src={url}
				title={labels[view]}
				className="min-h-0 w-full grow border-0 bg-background"
			/>
		</div>
	);
}
