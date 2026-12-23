// The texts of the plugin that Pi itself lists (the command menu). The keys' labels are in `keymap.ts`, beside them.

import { vimPlugin } from "./plugin.ts";

export const messages = vimPlugin.messages({
	en: {
		toggle: "Turn Vim keys on or off",
		settings: "Vim settings…",
		vim: "Vim mode, modal, keyboard, keymap, bindings",
		problems: "Problems in your settings",
		file: "Your settings file",
		make: "Create my settings file, or say where it is",
		keys: "Keys",
		listed: "Actions and commands you can bind…",
		actions: "Vim's own actions (pick one to copy its name)",
		commands: "Pi's commands (pick one to copy its name)",
	},
});
