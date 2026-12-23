// What "Create my settings file" writes: short, working, each setting with a word on it.

export const STARTER = `// Your Vim keys. Saving this file applies it, no reload needed; what can't be used is said beside the mode.
// Every action and command has its name in Cmd+K, "Vim settings…"; pressing ? in normal mode shows the keys you have.
// A whole layout to take from: https://github.com/sudoish/pi-vim/blob/main/examples/sudoish.jsonc
{
	// On for everyone on this Pi who hasn't turned Vim keys on or off themselves.
	"enabled": true,

	// The key "Leader" stands for below.
	"leader": "Space",

	// Two letters that leave insert mode when typed quickly, such as "jk"; null for none.
	"insertEscape": null,

	// Your keys, by where they work. They win over the plugin's own.
	"map": {
		"normal": {
			"H": "session.previous",
			"L": "session.next",
			"Leader n": { "run": "pi:pi.coding.new-session", "label": "New session" },
			"Leader s": { "run": "pi:pi.sessions.switch", "label": "Switch session" },
			"Leader w v": { "run": "pi:pi.layout.split-right", "label": "Split to the right" },
			"Leader w s": { "run": "pi:pi.layout.split-down", "label": "Split down" },
			"Leader w q": { "run": "pi:pi.layout.close", "label": "Close the pane" }
		}
	},

	// What the hints call a group of keys.
	"groups": { "Leader w": "windows" },

	// Keys of the plugin you don't want, such as { "normal": ["C-c"] }.
	"unmap": {}
}
`;
