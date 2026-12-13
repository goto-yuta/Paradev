import { useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { toast } from "@superset/ui/sonner";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";
import { resolveProjectIconUrl } from "renderer/hooks/host-projects/resolveProjectIconUrl";
import { useHostProjects } from "renderer/hooks/host-projects/useHostProjects";
import { getHostServiceClientByUrl } from "renderer/lib/host-service-client";
import { useFinalizeProjectSetup } from "renderer/react-query/projects/useFinalizeProjectSetup";
import { useAccessibleWorkspaces } from "renderer/routes/_authenticated/_dashboard/workspaces/hooks/useAccessibleWorkspaces";
import { useLocalHostService } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";
import type { StartLineProject } from "../../components/NowStartLine";
import {
	type LocalRepository,
	repoCandidateId,
	repoIconUrl,
	useLocalRepositories,
} from "../../hooks/useLocalRepositories";
import { guessProject } from "../../utils/guessProject";
import { recentProjectIds } from "../../utils/recentProjects";

/** A sentence, and the project it turned out to be about. */
export interface StartRequest {
	projectId: string;
	prompt: string;
}

/** Everything `NowStartLine` needs, minus the way out to the new-project modals. */
export interface StartLineApi {
	projects: readonly StartLineProject[];
	repos: readonly LocalRepository[];
	target: StartLineProject | null;
	targetIsNew: boolean;
	fromSentence: boolean;
	value: string;
	isStarting: boolean;
	addingRepoPath: string | null;
	onChange: (value: string) => void;
	onPickProject: (projectId: string) => void;
	onAddRepo: (repo: LocalRepository) => void;
	onStart: () => void;
}

/**
 * The sentence box's whole job up to the moment of starting: read the
 * project off the sentence, make a project out of a plain checkout if that
 * is what was named, and hand the caller a project and a prompt. What
 * happens then differs by where the box is — the "Now" screen hands the
 * draft to the create surface, a tile starts the workspace in place — so
 * that last step is the caller's.
 */
export function useStartLine(
	start: (request: StartRequest) => Promise<void> | void,
): StartLineApi {
	const { t } = useLingui();
	const { activeHostUrl } = useLocalHostService();
	const { projects: hostProjects } = useHostProjects();
	const { all } = useAccessibleWorkspaces();
	const queryClient = useQueryClient();
	const finalizeProjectSetup = useFinalizeProjectSetup();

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

	const onAddRepo = useCallback(
		async (repo: LocalRepository) => {
			if (addingRepoPath !== null) return;
			setAddingRepoPath(repo.path);
			const projectId = await makeProject(repo);
			setAddingRepoPath(null);
			if (projectId !== null) setPickedId(projectId);
		},
		[addingRepoPath, makeProject],
	);

	const onStart = useCallback(async () => {
		const prompt = sentence.trim();
		if (prompt === "" || target === null || isStarting) return;
		setIsStarting(true);
		try {
			const projectId =
				targetRepo === null ? target.id : await makeProject(targetRepo);
			if (projectId === null) return;
			setSentence("");
			setPickedId(null);
			await start({ projectId, prompt });
		} finally {
			setIsStarting(false);
		}
	}, [sentence, target, targetRepo, isStarting, makeProject, start]);

	return {
		projects,
		repos,
		target,
		targetIsNew: targetRepo !== null,
		fromSentence: guess?.from === "sentence" && pickedId === null,
		value: sentence,
		isStarting,
		addingRepoPath,
		onChange: setSentence,
		onPickProject: setPickedId,
		onAddRepo: (repo) => void onAddRepo(repo),
		onStart: () => void onStart(),
	};
}
