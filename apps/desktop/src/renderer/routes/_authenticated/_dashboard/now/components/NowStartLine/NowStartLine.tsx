import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@superset/ui/dropdown-menu";
import { Input } from "@superset/ui/input";
import { Spinner } from "@superset/ui/spinner";
import { LuChevronDown, LuPlus } from "react-icons/lu";
import { WorkspaceProjectIcon } from "renderer/routes/_authenticated/_dashboard/workspaces/components/WorkspaceProjectIcon";
import {
	type LocalRepository,
	repoIconUrl,
} from "../../hooks/useLocalRepositories";

export interface StartLineProject {
	id: string;
	name: string;
	iconUrl: string | null;
}

interface NowStartLineProps {
	projects: readonly StartLineProject[];
	/** Checkouts on this machine that are not projects yet. */
	repos: readonly LocalRepository[];
	/** Where this would start — read off the sentence, or your history. */
	target: StartLineProject | null;
	/** True when a word in the sentence named the target. */
	fromSentence: boolean;
	/** The target is a checkout that starting will turn into a project. */
	targetIsNew: boolean;
	value: string;
	isStarting: boolean;
	/** Path of the repo currently being turned into a project. */
	addingRepoPath: string | null;
	onChange: (value: string) => void;
	onPickProject: (projectId: string) => void;
	onAddRepo: (repo: LocalRepository) => void;
	onNewProject: () => void;
	onStart: () => void;
	/** The box takes the caret on mount: a tile opened by a shortcut is here to be typed into. */
	autoFocus?: boolean;
}

/**
 * One sentence starts a workspace. The project is read off the sentence, so
 * the common case needs no pick at all — the line underneath says which
 * project it landed on, and the picker next to it also carries the checkouts
 * on this machine that are not projects yet, so a new one is a click.
 */
export function NowStartLine({
	projects,
	repos,
	target,
	fromSentence,
	targetIsNew,
	value,
	isStarting,
	addingRepoPath,
	onChange,
	onPickProject,
	onAddRepo,
	onNewProject,
	onStart,
	autoFocus = false,
}: NowStartLineProps) {
	const { t } = useLingui();
	const canStart = value.trim().length > 0 && target !== null && !isStarting;
	const showsRepoList = projects.length === 0 && repos.length > 0;

	/**
	 * Starting something that does not exist yet is its own way to begin,
	 * not the last line of a list of what already does. So it stands beside
	 * the picker rather than at the bottom of it, and stays there once the
	 * sentence has found a project — changing your mind about where this
	 * goes should not mean going back into a menu to find it.
	 */
	const newProject = (
		<Button
			type="button"
			size="sm"
			variant="outline"
			className="h-6"
			onClick={() => onNewProject()}
		>
			<LuPlus aria-hidden="true" />
			<Trans>New project</Trans>
		</Button>
	);

	const projectMenu = (trigger: React.ReactNode) => (
		<DropdownMenu modal={false}>
			<DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
			<DropdownMenuContent
				align="start"
				className="max-h-[60vh] min-w-[16rem] overflow-y-auto"
			>
				{projects.map((project) => (
					<DropdownMenuItem
						key={project.id}
						onSelect={() => onPickProject(project.id)}
					>
						<WorkspaceProjectIcon
							projectName={project.name}
							iconUrl={project.iconUrl}
							size="sm"
						/>
						{project.name}
					</DropdownMenuItem>
				))}
				{repos.length > 0 && (
					<>
						{projects.length > 0 && <DropdownMenuSeparator />}
						<DropdownMenuLabel className="font-semibold text-[10px] text-muted-foreground/70 uppercase tracking-wider">
							<Trans>Repositories on this computer</Trans>
						</DropdownMenuLabel>
						{repos.map((repo) => (
							<DropdownMenuItem
								key={repo.path}
								onSelect={() => onAddRepo(repo)}
							>
								<WorkspaceProjectIcon
									projectName={repo.name}
									iconUrl={repoIconUrl(repo)}
									size="sm"
								/>
								{repo.name}
							</DropdownMenuItem>
						))}
					</>
				)}
				{(projects.length > 0 || repos.length > 0) && <DropdownMenuSeparator />}
				<DropdownMenuItem onSelect={() => onNewProject()}>
					<LuPlus aria-hidden="true" />
					<Trans>New project</Trans>
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);

	return (
		<section className="flex flex-col gap-2 rounded-[10px] border border-border bg-card px-4 py-3.5">
			<div className="flex flex-wrap items-center gap-2">
				<Input
					autoFocus={autoFocus}
					value={value}
					onChange={(event) => onChange(event.target.value)}
					onKeyDown={(event) => {
						if (event.key !== "Enter" || event.shiftKey) return;
						event.preventDefault();
						if (canStart) onStart();
					}}
					placeholder={t({
						message: "One sentence. The project is worked out for you.",
					})}
					aria-label={t({ message: "Start something in one sentence" })}
					className="min-w-0 grow basis-72"
				/>
				<Button
					type="button"
					size="sm"
					disabled={!canStart}
					onClick={() => onStart()}
				>
					<Trans>Start</Trans>
				</Button>
			</div>

			<div className="flex min-h-6 flex-wrap items-center gap-2 text-muted-foreground text-xs">
				{target !== null ? (
					<>
						<Trans>Starts in</Trans>
						{projectMenu(
							<Button
								type="button"
								size="sm"
								variant="outline"
								className="h-6 gap-1.5 px-2"
							>
								<WorkspaceProjectIcon
									projectName={target.name}
									iconUrl={target.iconUrl}
									size="sm"
								/>
								<span className="font-medium text-foreground">
									{target.name}
								</span>
								<LuChevronDown aria-hidden="true" />
							</Button>,
						)}
						<span>
							{targetIsNew ? (
								<Trans>— found here; starting makes it a project</Trans>
							) : fromSentence ? (
								<Trans>— your sentence named it</Trans>
							) : (
								<Trans>— the project you worked in last</Trans>
							)}
						</span>
						{newProject}
					</>
				) : showsRepoList ? (
					<>
						<Trans>
							Repositories found on this computer. Pick one to make it a
							project.
						</Trans>
						{newProject}
					</>
				) : projects.length === 0 && repos.length === 0 ? (
					<>
						<Trans>No git repository found on this computer.</Trans>
						<Button
							type="button"
							size="sm"
							variant="outline"
							className="h-6"
							onClick={() => onNewProject()}
						>
							<LuPlus aria-hidden="true" />
							<Trans>New project</Trans>
						</Button>
					</>
				) : (
					<>
						{projectMenu(
							<Button type="button" size="sm" variant="outline" className="h-6">
								<Trans>Pick a project</Trans>
								<LuChevronDown aria-hidden="true" />
							</Button>,
						)}
						{newProject}
					</>
				)}
			</div>

			{showsRepoList && (
				<ul className="flex flex-col gap-px overflow-hidden rounded-[8px] border border-border bg-border">
					{repos.map((repo) => (
						<li key={repo.path}>
							<button
								type="button"
								disabled={addingRepoPath !== null}
								onClick={() => onAddRepo(repo)}
								className="flex w-full items-center gap-2.5 bg-sidebar px-3 py-2 text-left hover:bg-tertiary-active disabled:opacity-60"
							>
								<WorkspaceProjectIcon
									projectName={repo.name}
									iconUrl={repoIconUrl(repo)}
									size="sm"
								/>
								<span className="shrink-0 font-medium text-sm">
									{repo.name}
								</span>
								<span className="min-w-0 grow truncate text-muted-foreground text-xs">
									{repo.path}
								</span>
								{addingRepoPath === repo.path && <Spinner className="size-3" />}
							</button>
						</li>
					))}
				</ul>
			)}
		</section>
	);
}
