/**
 * Electron Builder Configuration - Turn
 *
 * The improved fork, packaged under its own name and bundle id so it installs
 * beside a stable Paradev. It never publishes: updates come from rebuilding
 * this checkout, not from upstream releases.
 *
 * The build must also carry SUPERSET_WORKSPACE_NAME=turn, which is what gives
 * the app its own home and its own single-instance lock; `build:turn` sets it.
 * electron.vite.config.ts loads the repo `.env` with `override: true`, so that
 * file has to be out of the way for the build — a workspace `.env` would
 * otherwise name the app after the worktree and hand it the stock install's
 * storage, where the single-instance lock kills it on launch.
 *
 * @see https://www.electron.build/configuration/configuration
 */

import { existsSync } from "node:fs";
import { join } from "node:path";
import type { Configuration } from "electron-builder";
import baseConfig, {
	legacyAppName,
	toInstallerFileName,
} from "./electron-builder";
import pkg from "./package.json";
import { builderProductName } from "./scripts/builder-product-name";
import { localizeMacDisplayName } from "./scripts/localize-display-name";
import { normalizeLinuxFileModes } from "./scripts/normalize-linux-file-modes";

const productName = "Turn";
const legacyProductName = `${legacyAppName} Turn`;
const displayName = productName;
const macIconPath = join(pkg.resources, "build/icons/icon-turn.icns");

const config: Configuration = {
	...baseConfig,
	appId: "com.superset.desktop.turn",
	productName: builderProductName({ productName, legacyProductName }),
	afterPack: async (context) => {
		await localizeMacDisplayName(displayName, legacyProductName)(context);
		await normalizeLinuxFileModes(context);
	},

	publish: null,
	generateUpdatesFilesForAllChannels: false,

	dmg: {
		...baseConfig.dmg,
		title: displayName,
		artifactName: `${toInstallerFileName(displayName)}-\${version}-\${arch}.\${ext}`,
	},

	mac: {
		...baseConfig.mac,
		...(existsSync(macIconPath) ? { icon: macIconPath } : {}),
		notarize: false,
		artifactName: `Turn-\${version}-\${arch}.\${ext}`,
		extendInfo: {
			...baseConfig.mac?.extendInfo,
			CFBundleName: productName,
			CFBundleExecutable: legacyProductName,
			CFBundleDisplayName: legacyProductName,
		},
	},
};

export default config;
