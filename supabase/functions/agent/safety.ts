// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Command center safety rules. Every step the AI proposes is sorted into one of three groups
// BY THESE RULES, never by the AI itself:
//
//   safe     – only looks at things (list files, read a file, check disk space, open an app or a site).
//   review   – changes something (moves/deletes files, installs, writes, sends data off the Mac).
//              Needs your tap in the app, and by default a "Run it?" prompt on the Mac too.
//   blocked  – never runs, even if approved: admin/sudo, wiping disks, turning off Mac security,
//              reading passwords/keys/cookies, piping downloads straight into a shell, touching
//              Authentic's own sign-in files.
//
// The Mac helper checks the same blocked list again before running anything.

export type Risk = "safe" | "review" | "blocked";

const BLOCKED: [RegExp, string][] = [
  [/(^|[\s;&|(`])(sudo|su|doas)\s/, "Needs admin rights (sudo). Do that one yourself."],
  [/\brm\s+(-[a-z]*\s+)*(-[a-z]*r[a-z]*f|-[a-z]*f[a-z]*r)[a-z]*\s+(\/|~|\$HOME|\*)(\s|\/?\*?$|\/\s)/i, "Would delete your whole disk or home folder."],
  [/\b(mkfs|newfs_\w+|fdisk|gpt)\b|diskutil\s+(erase|zero|secureErase|partition|reformat)|\bdd\s+[^|]*of=\/dev\//i, "Would erase or reformat a disk."],
  [/\b(shutdown|halt|reboot)\b|pmset\s+(sleepnow|restoredefaults)/i, "Would shut down or restart the Mac."],
  [/\b(csrutil|spctl\s+--master-disable|spctl\s+--global-disable|tccutil\s+reset|fdesetup|nvram)\b/i, "Would change the Mac's built-in security."],
  [/\bsecurity\s+(find-(generic|internet)-password|dump-keychain|export|unlock-keychain|delete-keychain)/i, "Would read your saved passwords."],
  [/(\.ssh\/|\.aws\/|\.gnupg\/|\.netrc|\.config\/gh\/hosts|Keychains?\/|Cookies|Login Data|\.npmrc|\.pypirc|\.docker\/config\.json|\.kube\/config|id_(rsa|ed25519|ecdsa))/i, "Would touch your keys, passwords or browser sign-ins."],
  [/\.authentic\b|com\.authentic\.bridge/i, "Would change Authentic's own sign-in or helper."],
  [/\b(curl|wget)\b[^|]*\|\s*(sudo\s+)?(ba|z|da|fi|k)?sh\b|\b(ba|z)?sh\s+-c\s+["']?\$\((curl|wget)/i, "Runs a downloaded script without looking at it first."],
  [/:\(\)\s*\{\s*:\|:&\s*\}\s*;\s*:/, "That's a fork bomb."],
  [/\bchmod\s+(-R\s+)?[0-7]*777\s+\/(\s|$)|\bchown\s+-R\s+\S+\s+\/(\s|$)/i, "Would change permissions on the whole disk."],
  [/\bdscl\s+\S+\s+-(passwd|create|delete)|\bsysadminctl\b|\bdseditgroup\b/i, "Would change Mac user accounts or passwords."],
  [/\bcrontab\s+-r\b/i, "Would wipe all scheduled jobs."],
  [/\bkillall\s+(-9\s+)?(loginwindow|WindowServer|launchd)\b|\bkill\s+(-9\s+)?1\b/i, "Would crash or log out the Mac."],
  [/\bhistory\s+-c\b|\brm\b[^;|&]*\.(zsh|bash)_history/i, "Would erase your command history."],
];

// Commands that only look at things. Anything not listed here (or used with a write/delete flag)
// is "review".
const SAFE_FIRST = new Set([
  "ls", "pwd", "whoami", "id", "date", "cal", "uptime", "sw_vers", "uname", "hostname", "df", "du", "cat", "head", "tail",
  "wc", "file", "stat", "find", "mdfind", "mdls", "grep", "egrep", "fgrep", "rg", "which", "type", "echo", "printf",
  "ps", "top", "system_profiler", "pmset", "networksetup", "scutil", "ifconfig", "ipconfig", "ping", "dig", "nslookup",
  "host", "sort", "uniq", "cut", "tr", "awk", "jq", "less", "more", "tree", "open", "basename", "dirname", "realpath",
  "sysctl", "vm_stat", "diskutil", "tmutil", "softwareupdate", "brew", "git", "python3", "node", "npm", "defaults",
  "osascript", "shortcuts", "mdutil", "lsof", "netstat", "env", "printenv", "true", "test", "[", "plutil", "xattr",
  "screencapture", "pbpaste", "say", "afplay",
]);

// For commands that can both look and change: the read-only forms.
const READ_ONLY_FORMS: Record<string, RegExp> = {
  find: /^(?!.*\s-(delete|exec|execdir|ok|okdir|fprint|fls)\b)/,
  pmset: /^pmset\s+-g\b/,
  networksetup: /^networksetup\s+-(get|list)/,
  scutil: /^scutil\s+--(get|dns|proxy|nwi)\b/,
  diskutil: /^diskutil\s+(list|info|apfs\s+list)\b/,
  tmutil: /^tmutil\s+(status|listbackups|latestbackup|destinationinfo)\b/,
  softwareupdate: /^softwareupdate\s+(-l|--list|--history)\b/,
  brew: /^brew\s+(list|info|search|outdated|doctor|config|--version|leaves|deps)\b/,
  git: /^git\s+(status|log|diff|show|branch|remote\s+-v|rev-parse|ls-files|describe|blame|shortlog|config\s+--get)\b/,
  python3: /^python3\s+(--version|-V)\s*$/,
  node: /^node\s+(--version|-v)\s*$/,
  npm: /^npm\s+(--version|-v|ls|list|view|outdated)\b/,
  defaults: /^defaults\s+(read|read-type|domains)\b/,
  sysctl: /^sysctl\s+(?!.*=)/,
  osascript: /^osascript\s+-e\s+(["'])(tell application ".+?" to (activate|launch|get (name|version|URL of .+|title of .+))|display (notification|dialog) .+|get volume settings|path to .+)\1\s*$/i,
  shortcuts: /^shortcuts\s+(list|view)\b/,
  mdutil: /^mdutil\s+-s\b/,
  xattr: /^xattr\s+(-l\s+)?(?!.*\s-[dcw])/,
  plutil: /^plutil\s+(-p|-lint)\b/,
  top: /^top\s+-l\s*\d+/,
  awk: /^(?!.*(system|getline|>|print\s*\|))/,
  env: /^env\s*$/,
  sort: /^(?!.*\s-o\b)/,
  uniq: /^uniq(\s+-\S+)*(\s+[^\s-]\S*)?\s*$/,
  tree: /^(?!.*\s-o\b)/,
  open: /^open\s+(-a\s+("[^"]+"|'[^']+'|\S+)(\s+(https?:\/\/\S+|"[^"]+"|'[^']+'|\S+))?|-R\s+\S+|https?:\/\/\S+|"[^"]+"|'[^']+'|[~\/.\w][^\s;|&]*)\s*$/,
  screencapture: /^screencapture\s+(-x\s+)?(~\/(Desktop|Downloads|Pictures)\/|\/tmp\/)\S+\.(png|jpg)\s*$/,
};

function segments(cmd: string): string[] {
  return cmd.split(/\s*(?:\|\||&&|;|\||\n)\s*/).map((s) => s.trim()).filter(Boolean);
}

export function classify(command: string): { risk: Risk; reason: string } {
  const cmd = command.trim();
  if (!cmd) return { risk: "blocked", reason: "Empty command." };
  if (cmd.length > 2000) return { risk: "blocked", reason: "Command is too long to check safely." };
  for (const [re, why] of BLOCKED) if (re.test(cmd)) return { risk: "blocked", reason: why };

  // Writing to files, command substitution, background jobs or uploads always need a look.
  if (/(^|[^0-9&])>{1,2}(?!&)|\$\(|`|(^|\s)&\s*$|\btee\b/.test(cmd)) return { risk: "review", reason: "Writes or runs something extra." };
  if (/\b(curl|wget)\b.*\s(-d|--data\S*|-F|--form|-T|--upload-file)\b|\b(scp|sftp|rsync|nc|ncat|ftp)\b/i.test(cmd)) {
    return { risk: "review", reason: "Sends data off this Mac." };
  }

  for (const seg of segments(cmd)) {
    const first = seg.split(/\s+/)[0].replace(/^.*\//, "");
    if (!SAFE_FIRST.has(first)) return { risk: "review", reason: "Changes something on your Mac." };
    const form = READ_ONLY_FORMS[first];
    if (form && !form.test(seg)) return { risk: "review", reason: "Changes something on your Mac." };
  }
  return { risk: "safe", reason: "Only looks, doesn't change anything." };
}
