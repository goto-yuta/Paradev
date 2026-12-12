import { Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { Input } from "@superset/ui/input";
import { useState } from "react";
import { WorkspaceProjectIcon } from "renderer/routes/_authenticated/_dashboard/workspaces/components/WorkspaceProjectIcon";
import type { AccessibleV2Workspace } from "renderer/routes/_authenticated/_dashboard/workspaces/hooks/useAccessibleWorkspaces";

interface NowWaitingCardProps {
	workspace: AccessibleV2Workspace;
	line: string | null;
	canReply: boolean;
	isSending: boolean;
	onOpen: () => void;
	onReply: (text: string) => Promise<void>;
}

export function NowWaitingCard({
	workspace,
	line,
	canReply,
	isSending,
	onOpen,
	onReply,
}: NowWaitingCardProps) {
	const { t } = useLingui();
	const { formatCompactRelativeTime } = useFormat();
	const [draft, setDraft] = useState("");

	const submit = async () => {
		const text = draft.trim();
		if (text.length === 0 || isSending) return;
		await onReply(text);
		setDraft("");
	};

	return (
		<article className="flex flex-col gap-2.5 rounded-[10px] border border-border border-l-2 border-l-highlight bg-card px-4 py-3.5">
			<div className="flex min-w-0 flex-wrap items-center gap-2.5">
				<WorkspaceProjectIcon
					projectName={workspace.projectName ?? workspace.name}
					iconUrl={workspace.projectIconUrl}
					size="sm"
				/>
				<span className="text-muted-foreground text-xs">
					{workspace.projectName}
				</span>
				<button
					type="button"
					onClick={onOpen}
					className="font-semibold text-sm hover:underline"
				>
					{workspace.name}
				</button>
				<span className="font-mono text-muted-foreground text-xs">
					{workspace.branch}
				</span>
				<span className="grow" />
				{workspace.lastAgentEventAt !== null && (
					<span className="text-muted-foreground text-xs">
						{formatCompactRelativeTime(workspace.lastAgentEventAt)}
					</span>
				)}
			</div>

			<p className="whitespace-pre-wrap text-sm leading-relaxed">
				{line ?? (
					<span className="text-muted-foreground">
						<Trans>Waiting on you — open it to see what it asked.</Trans>
					</span>
				)}
			</p>

			<div className="flex flex-wrap items-center gap-2">
				{canReply && (
					<Input
						value={draft}
						onChange={(event) => setDraft(event.target.value)}
						onKeyDown={(event) => {
							if (event.key === "Enter" && !event.shiftKey) {
								event.preventDefault();
								void submit();
							}
						}}
						placeholder={t({ message: "Answer here" })}
						aria-label={t({ message: "Answer here" })}
						className="min-w-0 grow basis-60"
					/>
				)}
				{canReply && (
					<Button
						type="button"
						size="sm"
						disabled={draft.trim().length === 0 || isSending}
						onClick={() => void submit()}
					>
						<Trans>Send</Trans>
					</Button>
				)}
				<Button type="button" size="sm" variant="outline" onClick={onOpen}>
					<Trans>Open</Trans>
				</Button>
			</div>
		</article>
	);
}
