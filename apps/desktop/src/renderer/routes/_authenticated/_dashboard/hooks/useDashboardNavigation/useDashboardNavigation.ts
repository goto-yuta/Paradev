import { useNavigate } from "@tanstack/react-router";
import { GATED_FEATURES, usePaywall } from "renderer/components/Paywall";
import { useMatchRoute } from "renderer/hooks/useMatchRoute";
import { cloudTrpc } from "renderer/lib/cloud-trpc";
import { useIsChatSection } from "renderer/routes/_authenticated/_dashboard/hooks/useIsChatSection";
import {
	pullRequestsSearchFromFilters,
	usePullRequestsFilterStore,
} from "renderer/routes/_authenticated/_dashboard/pull-requests/stores/pullRequestsFilterStore";
import { readLastTiles } from "renderer/routes/_authenticated/_dashboard/side-by-side/utils/lastTiles";
import {
	tasksSearchFromFilters,
	useTasksFilterStore,
} from "renderer/routes/_authenticated/_dashboard/tasks/stores/tasks-filter-state";

/** The rail's destinations. Each list screen reopens with the filters it last showed. */
export function useDashboardNavigation() {
	const navigate = useNavigate();
	const matchRoute = useMatchRoute();
	const { gateFeature, hasAccess } = usePaywall();
	const cloudUtils = cloudTrpc.useUtils();
	const isChatSection = useIsChatSection();

	// Automations are Pro, but an org that already has some (a downgrade) can
	// still reach the list to pause, edit, or delete them; the page gates the
	// actions that need the plan. A Free org with none meets the paywall here.
	// If the list can't be read the answer is unknown, so let the click
	// through: an empty list page gates every action itself, and a wrong
	// paywall on a downgraded org would be the worse mistake.
	const openAutomations = async () => {
		if (hasAccess(GATED_FEATURES.AUTOMATIONS)) {
			navigate({ to: "/automations" });
			return;
		}
		const automations = await cloudUtils.automation.list
			.fetch()
			.catch(() => null);
		if (automations === null || automations.length > 0) {
			navigate({ to: "/automations" });
			return;
		}
		gateFeature(GATED_FEATURES.AUTOMATIONS, () => {
			navigate({ to: "/automations" });
		});
	};

	return {
		isHomeOpen: !!matchRoute({ to: "/now" }),
		openHome: () => navigate({ to: "/now" }),

		isChannelsOpen: isChatSection,
		openChannels: () => navigate({ to: "/chats" }),

		isWorkspacesOpen: !!matchRoute({ to: "/workspaces" }),
		openWorkspaces: () => navigate({ to: "/workspaces" }),

		isAutomationsOpen: !!matchRoute({ to: "/automations", fuzzy: true }),
		openAutomations,
		openFailedAutomations: () =>
			navigate({
				to: "/automations/runs",
				search: { status: "failed", scope: "mine" },
			}),

		isTasksOpen: !!matchRoute({ to: "/tasks", fuzzy: true }),
		openTasks: () =>
			gateFeature(GATED_FEATURES.TASKS, () => {
				const tasksFilters = useTasksFilterStore.getState();
				navigate({
					to: "/tasks",
					search: tasksSearchFromFilters({
						tab: tasksFilters.tab,
						assignee: tasksFilters.assignee,
						label: tasksFilters.label,
						search: tasksFilters.search,
						typeTab: tasksFilters.typeTab,
						projectFilters: tasksFilters.projectFilters,
						includeClosedIssues: tasksFilters.includeClosedIssues,
					}),
				});
			}),

		isPullRequestsOpen: !!matchRoute({ to: "/pull-requests", fuzzy: true }),
		openPullRequests: () => {
			const pullRequestsFilters = usePullRequestsFilterStore.getState();
			return navigate({
				to: "/pull-requests",
				search: pullRequestsSearchFromFilters({
					search: pullRequestsFilters.search,
					projectFilters: pullRequestsFilters.projectFilters,
					authorFilter: pullRequestsFilters.authorFilter,
					reviewerFilter: pullRequestsFilters.reviewerFilter,
					reviewFilter: pullRequestsFilters.reviewFilter,
					includeClosed: pullRequestsFilters.includeClosed,
					mergedOnly: pullRequestsFilters.mergedOnly,
				}),
			});
		},

		isPagesOpen: !!matchRoute({ to: "/pages", fuzzy: true }),
		openPages: () => navigate({ to: "/pages" }),

		isPluginsOpen: !!matchRoute({ to: "/plugins", fuzzy: true }),
		openPlugins: () => navigate({ to: "/plugins" }),

		isMailOpen: !!matchRoute({ to: "/mail", fuzzy: true }),
		openMail: () => navigate({ to: "/mail" }),

		isBoardOpen: !!matchRoute({ to: "/side-by-side", fuzzy: true }),
		// The board's tiles live in the address, so going there with none
		// would wipe it. It leaves what it was holding behind for this.
		openBoard: () => {
			const ids = readLastTiles();
			return navigate({
				to: "/side-by-side",
				search: ids === null ? {} : { ids },
			});
		},
	};
}
