/**
 * Electron Builder Configuration - Turn
 *
 * The improved fork, packaged under its own name and bundle id so it installs
 * beside a stable Paradev. It never publishes: updates come from rebuilding
 * this checkout, not from upstream releases.
 *
 * `release:turn` builds the same app for other people: signed with a Developer
 * ID and notarized, so a Mac that is not this one will open it. `build:turn`
 * stays unsigned and local — faster, and it needs no credentials.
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

/** Set by `release:turn`: a build meant to leave this machine. */
const isRelease = process.env.TURN_RELEASE === "1";

const productName = "Turn";
const legacyProductName = `${legacyAppName} Turn`;
const displayName = productName;
const macIconPath = join(pkg.resources, "build/icons/icon-turn.icns");

const config: Configuration = {
	...baseConfig,
	// Our own identifier, not Superset's: this app is handed to other people
	// under our name, and the bundle id is part of that name.
	appId: "ai.kintsuba.turn",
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
		// Apple's check that the app is ours and unmodified. Without it macOS
		// refuses to open a downloaded build; with it the download just works.
		// Needs a Developer ID in the keychain and APPLE_* credentials, which
		// a local build has no reason to ask for.
		notarize: isRelease,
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
