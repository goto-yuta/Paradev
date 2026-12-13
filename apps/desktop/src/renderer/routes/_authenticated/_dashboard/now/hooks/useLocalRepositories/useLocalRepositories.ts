import { useQuery } from "@tanstack/react-query";
import { getHostServiceClientByUrl } from "renderer/lib/host-service-client";
import { useLocalHostService } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";

export interface LocalRepository {
	path: string;
	name: string;
	remoteUrl: string | null;
	repoOwner: string | null;
	repoName: string | null;
}

/** One sweep of the usual checkout folders is plenty for a sitting. */
const RESCAN_AFTER_MS = 5 * 60_000;

/**
 * Git checkouts on this machine that are not projects yet. The host does the
 * walking; this just holds the answer long enough that the picker never
 * stalls on it.
 */
export function useLocalRepositories(): LocalRepository[] {
	const { activeHostUrl } = useLocalHostService();
	const { data } = useQuery({
		queryKey: ["now-local-repositories", activeHostUrl],
		enabled: activeHostUrl !== null,
		staleTime: RESCAN_AFTER_MS,
		refetchOnWindowFocus: false,
		queryFn: async (): Promise<LocalRepository[]> => {
			if (activeHostUrl === null) return [];
			return getHostServiceClientByUrl(
				activeHostUrl,
			).project.listLocalRepositories.query();
		},
	});
	return data ?? [];
}

/**
 * A found repo stands in for a project in the picker until it is one, so it
 * needs an id that cannot collide with a project's.
 */
export function repoCandidateId(repo: LocalRepository): string {
	return `repo:${repo.path}`;
}

export function repoIconUrl(repo: LocalRepository): string | null {
	return repo.repoOwner === null
		? null
		: `https://github.com/${repo.repoOwner}.png?size=64`;
}
