import { Trans, useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { sanitizePromptForPty } from "@superset/shared/agent-prompt-launch";
import { Button } from "@superset/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@superset/ui/dropdown-menu";
import { toast } from "@superset/ui/sonner";
import { cn } from "@superset/ui/utils";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useMemo, useState } from "react";
import { LuPlus } from "react-icons/lu";
import { resolveProjectIconUrl } from "renderer/hooks/host-projects/resolveProjectIconUrl";
import { useHostProjects } from "renderer/hooks/host-projects/useHostProjects";
import { getHostServiceClientByUrl } from "renderer/lib/host-service-client";
import { useFinalizeProjectSetup } from "renderer/react-query/projects/useFinalizeProjectSetup";
import { navigateToWorkspace } from "renderer/routes/_authenticated/_dashboard/utils/workspace-navigation";
import { useAccessibleWorkspaces } from "renderer/routes/_authenticated/_dashboard/workspaces/hooks/useAccessibleWorkspaces";
import { useLocalHostService } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";
import {
	useOpenEmptyProjectModal,
	useOpenNewProjectModal,
	useOpenTemplateGalleryModal,
} from "renderer/stores/add-repository-modal";
import { useNewWorkspaceDraftStore } from "renderer/stores/new-workspace-draft";
import { NowRow } from "./components/NowRow";
import { NowStartLine } from "./components/NowStartLine";
import { NowWaitingCard } from "./components/NowWaitingCard";
import {
	agentLineTargets,
	useLatestAgentLines,
} from "./hooks/useLatestAgentLines";
import {
	type LocalRepository,
	repoCandidateId,
	repoIconUrl,
	useLocalRepositories,
} from "./hooks/useLocalRepositories";
import { guessProject } from "./utils/guessProject";
import {
	type NowSectionKey,
	nowSectionCounts,
	nowSections,
} from "./utils/nowSections";
import { recentProjectIds } from "./utils/recentProjects";
import { sideBySideDefaults } from "./utils/sideBySideDefaults";

export const Route = createFileRoute("/_authenticated/_dashboard/now/")({
	component: NowPage,
});

const DOT_CLASS: Record<NowSectionKey, string> = {
	waiting: "bg-highlight",
	working: "bg-success",
	finished: "bg-chart-4",
};

function NowPage() {
	const { t } = useLingui();
	const navigate = useNavigate();
	const { machineId, activeHostUrl } = useLocalHostService();
	const { all } = useAccessibleWorkspaces();
	const sections = useMemo(() => nowSections(all), [all]);
	const counts = useMemo(() => nowSectionCounts(sections), [sections]);
	const rows = useMemo(
		() => sections.flatMap((section) => section.rows),
		[sections],
	);
	const lines = useLatestAgentLines(rows);
	const replyTerminals = useMemo(() => {
		const byWorkspace = new Map<string, string>();
		for (const target of agentLineTargets(rows, machineId)) {
			byWorkspace.set(target.workspaceId, target.terminalId);
		}
		return byWorkspace;
	}, [rows, machineId]);
	const [sendingWorkspaceId, setSendingWorkspaceId] = useState<string | null>(
		null,
	);

	// ── Start something ──────────────────────────────────────────────
	// The sentence box lives here, on the screen you already have open: the
	// create surface only has to finish the job, so it is handed a filled
	// draft and told to start.
	const { projects: hostProjects } = useHostProjects();
	const projects = useMemo(
		() =>
			hostProjects
				.filter((project) => project.projectKey !== "")
				.map((project) => ({
					id: project.projectKey,
					name: project.name,
					iconUrl: resolveProjectIconUrl(project),
				})),
		[hostProjects],
	);
	const repos = useLocalRepositories();
	const recentProjects = useMemo(() => recentProjectIds(all), [all]);
	const sideBySide = useMemo(() => sideBySideDefaults(all), [all]);
	const queryClient = useQueryClient();
	const [sentence, setSentence] = useState("");
	const [pickedId, setPickedId] = useState<string | null>(null);
	const [isStarting, setIsStarting] = useState(false);
	const [addingRepoPath, setAddingRepoPath] = useState<string | null>(null);

	// A checkout that is not a project yet still answers a sentence that names
	// it — it only becomes a project at the moment you start.
	const candidates = useMemo(
		() => [
			...projects.map((project) => ({
				id: project.id,
				name: project.name,
				repoName: null,
			})),
			...repos.map((repo) => ({
				id: repoCandidateId(repo),
				name: repo.name,
				repoName: repo.repoName,
			})),
		],
		[projects, repos],
	);
	const guess = useMemo(
		() =>
			sentence.trim() === ""
				? null
				: guessProject(sentence, candidates, recentProjects),
		[sentence, candidates, recentProjects],
	);
	const targetId = pickedId ?? guess?.projectId ?? null;
	const targetProject =
		projects.find((project) => project.id === targetId) ?? null;
	const targetRepo =
		repos.find((repo) => repoCandidateId(repo) === targetId) ?? null;
	const target =
		targetProject ??
		(targetRepo === null
			? null
			: {
					id: repoCandidateId(targetRepo),
					name: targetRepo.name,
					iconUrl: repoIconUrl(targetRepo),
				});

	const finalizeProjectSetup = useFinalizeProjectSetup();
	const makeProject = useCallback(
		async (repo: LocalRepository): Promise<string | null> => {
			if (!activeHostUrl) return null;
			try {
				const created = await getHostServiceClientByUrl(
					activeHostUrl,
				).project.create.mutate({
					name: repo.name,
					mode: { kind: "importLocal", repoPath: repo.path },
				});
				// The app's own after-create step: without it the project is not
				// in the sidebar and its caches stay stale.
				finalizeProjectSetup(activeHostUrl, {
					projectId: created.projectId,
					repoPath: repo.path,
				});
				// Awaited, and a refetch rather than an invalidation: the create
				// surface reads "is this project set up on this host?" straight off
				// this list, so leaving before it lands sends you to the project's
				// settings instead of starting. The key is matched by prefix so it
				// covers the list under whichever host URL spelling is cached.
				await Promise.all([
					queryClient.refetchQueries({ queryKey: ["project", "list"] }),
					queryClient.refetchQueries({
						queryKey: ["host-service", "projects", "list"],
					}),
				]);
				void queryClient.invalidateQueries({
					queryKey: ["now-local-repositories"],
				});
				return created.projectId;
			} catch (error) {
				toast.error(t({ message: "Couldn't add that repository" }), {
					description: errorMessage(error, t({ message: "Unknown error" })),
				});
				return null;
			}
		},
		[activeHostUrl, finalizeProjectSetup, queryClient, t],
	);

	const addRepo = useCallback(
		async (repo: LocalRepository) => {
			if (addingRepoPath !== null) return;
			setAddingRepoPath(repo.path);
			const projectId = await makeProject(repo);
			setAddingRepoPath(null);
			if (projectId !== null) setPickedId(projectId);
		},
		[addingRepoPath, makeProject],
	);

	// Making a project is rare enough to live behind one button, and the three
	// ways in are the app's own modals — mounted by the dashboard layout, so
	// this only has to ask for them.
	const openEmptyProject = useOpenEmptyProjectModal();
	const openClonedProject = useOpenNewProjectModal();
	const openTemplateGallery = useOpenTemplateGalleryModal();

	const updateDraft = useNewWorkspaceDraftStore((store) => store.updateDraft);
	const selectProject = useNewWorkspaceDraftStore(
		(store) => store.selectProject,
	);

	const start = useCallback(async () => {
		const text = sentence.trim();
		if (text === "" || target === null || isStarting) return;
		setIsStarting(true);
		try {
			const projectId =
				targetRepo === null ? target.id : await makeProject(targetRepo);
			if (projectId === null) return;
			selectProject(projectId);
			updateDraft({ promptDraft: [{ type: "text", text }] });
			setSentence("");
			setPickedId(null);
			await navigate({
				to: "/new-workspace",
				search: { projectId, start: true },
			});
		} finally {
			setIsStarting(false);
		}
	}, [
		sentence,
		target,
		targetRepo,
		isStarting,
		makeProject,
		selectProject,
		updateDraft,
		navigate,
	]);

	const open = useCallback(
		(workspaceId: string) => {
			void navigateToWorkspace(workspaceId, navigate);
		},
		[navigate],
	);

	const reply = useCallback(
		async (workspaceId: string, text: string) => {
			const terminalId = replyTerminals.get(workspaceId);
			if (terminalId === undefined || !activeHostUrl) return;
			setSendingWorkspaceId(workspaceId);
			try {
				await getHostServiceClientByUrl(activeHostUrl).terminal.send.mutate({
					workspaceId,
					terminalId,
					text: sanitizePromptForPty(text).trimEnd(),
					submit: true,
				});
			} catch (error) {
				toast.error(t({ message: "Couldn't send to agent" }), {
					description: errorMessage(error, t({ message: "Unknown error" })),
				});
			} finally {
				setSendingWorkspaceId(null);
			}
		},
		[replyTerminals, activeHostUrl, t],
	);

	const sectionTitle: Record<NowSectionKey, React.ReactNode> = {
		waiting: <Trans>Waiting on you</Trans>,
		working: <Trans>Working</Trans>,
		finished: <Trans>Finished · unread</Trans>,
	};

	const nothingHappening = rows.length === 0;

	return (
		<div className="flex h-full min-h-0 w-full min-w-0 grow flex-col">
			<header className="flex flex-wrap items-baseline gap-4 border-border border-b px-7 pt-5 pb-4">
				<h1 className="font-semibold text-xl tracking-tight">
					<Trans>Now</Trans>
				</h1>
				<div className="flex flex-wrap items-center gap-3.5 text-muted-foreground text-sm">
					{(["waiting", "working", "finished"] as NowSectionKey[]).map(
						(key) => (
							<span key={key} className="flex items-center gap-1.5">
								<span
									className={cn("size-1.5 rounded-full", DOT_CLASS[key])}
									aria-hidden="true"
								/>
								{sectionTitle[key]}{" "}
								<strong className="font-semibold text-foreground">
									{counts[key]}
								</strong>
							</span>
						),
					)}
				</div>
				<span className="grow" />
				<Button asChild size="sm" variant="outline">
					<Link to="/workspaces">
						<Trans>Everything else</Trans>
					</Link>
				</Button>
				<Button asChild size="sm" variant="outline">
					<Link to="/side-by-side" search={sideBySide}>
						<Trans>Side by side</Trans>
					</Link>
				</Button>
				<DropdownMenu modal={false}>
					<DropdownMenuTrigger asChild>
						<Button size="sm" variant="outline">
							<LuPlus aria-hidden="true" />
							<Trans>New project</Trans>
						</Button>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end" className="min-w-[14rem]">
						<DropdownMenuItem onSelect={() => void openEmptyProject()}>
							<Trans>Empty project</Trans>
						</DropdownMenuItem>
						<DropdownMenuItem onSelect={() => void openClonedProject()}>
							<Trans>Clone a repository</Trans>
						</DropdownMenuItem>
						<DropdownMenuItem onSelect={() => void openTemplateGallery()}>
							<Trans>From a template</Trans>
						</DropdownMenuItem>
					</DropdownMenuContent>
				</DropdownMenu>
				<Button asChild size="sm">
					<Link to="/new-workspace">
						<Trans>New workspace</Trans>
					</Link>
				</Button>
			</header>

			<div className="min-h-0 grow overflow-y-auto px-7 pt-4 pb-7">
				<NowStartLine
					projects={projects}
					repos={repos}
					target={target}
					targetIsNew={targetRepo !== null}
					fromSentence={guess?.from === "sentence" && pickedId === null}
					value={sentence}
					isStarting={isStarting}
					addingRepoPath={addingRepoPath}
					onChange={setSentence}
					onPickProject={setPickedId}
					onAddRepo={(repo) => void addRepo(repo)}
					onNewProject={() => void openEmptyProject()}
					onStart={() => void start()}
				/>

				{nothingHappening && (
					<p className="pt-10 text-center text-muted-foreground text-sm">
						<Trans>Nothing is running and nothing waits on you.</Trans>
					</p>
				)}

				{sections.map((section) =>
					section.rows.length === 0 ? null : (
						<section key={section.key}>
							<h2 className="mt-6 mb-2 flex items-center gap-2.5 font-semibold text-xs uppercase tracking-wider">
								<span
									className={cn(
										"size-1.5 rounded-full",
										DOT_CLASS[section.key],
									)}
									aria-hidden="true"
								/>
								{sectionTitle[section.key]}
								<span className="font-medium text-muted-foreground tracking-normal">
									{section.rows.length}
								</span>
							</h2>

							{section.key === "waiting" ? (
								<div className="flex flex-col gap-2">
									{section.rows.map((workspace) => (
										<NowWaitingCard
											key={workspace.id}
											workspace={workspace}
											line={lines.get(workspace.id) ?? null}
											canReply={replyTerminals.has(workspace.id)}
											isSending={sendingWorkspaceId === workspace.id}
											onOpen={() => open(workspace.id)}
											onReply={(text) => reply(workspace.id, text)}
										/>
									))}
								</div>
							) : (
								<div className="flex flex-col gap-px overflow-hidden rounded-[10px] border border-border bg-border">
									{section.rows.map((workspace) => (
										<NowRow
											key={workspace.id}
											workspace={workspace}
											line={lines.get(workspace.id) ?? null}
											dotClassName={DOT_CLASS[section.key]}
											onOpen={() => open(workspace.id)}
										/>
									))}
								</div>
							)}
						</section>
					),
				)}
			</div>
		</div>
	);
}
