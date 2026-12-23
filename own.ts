// What the plugin's facets share: the settings file as the server follows it, for every person signed in, and its place
// and its making, for owners.

import { arr, bool, method, obj, PersonId, Server, str, unknown } from "@earendil-works/pi-roam/v1";
import { vimPlugin } from "./plugin.ts";

/** The settings file, followed live. Keys and labels only, so everyone who signs in may read it: they apply to them. */
export const VimSettings = vimPlugin.remote("settings", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({ person: PersonId }),
	state: {
		/** What it holds (`configOf` reads it), `null` without one; its last good content while it can't be read. */
		content: obj({ raw: unknown() }),
		/** Why it can't be read (a comma missing), if so. */
		unreadable: arr(str()),
	},
});

/** The settings file's place: for owners, who may make it. */
export const VimSettingsFile = vimPlugin.remote("settings-file", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	state: {},
	methods: {
		/** Writes a first settings file where there is none; answers where it is, and whether this made it. */
		make: method(obj({}), obj({ path: str(), made: bool() })),
	},
});
