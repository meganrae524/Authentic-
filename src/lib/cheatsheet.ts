// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Starter page for the Cheat sheets screen: the Mac Terminal, Python and Maigret basics, in plain words.
// The big searchable lists (tools and shell one-liners) live in supabase/functions/ask/cheatsheetData.ts.
export type StarterItem = { title: string; note?: string; code?: string };
export type StarterGroup = { heading: string; items: StarterItem[] };

export const STARTER: StarterGroup[] = [
  {
    heading: 'Terminal on a Mac',
    items: [
      { title: 'Open it', note: 'Press Cmd + Space, type Terminal, press Enter. The black window is normal: you type a command and press Enter.' },
      { title: 'Where am I?', code: 'pwd' },
      { title: 'What is in this folder?', code: 'ls -la' },
      { title: 'Go into a folder', note: 'Type cd and a space, drag the folder into the window, press Enter.', code: 'cd ~/Documents' },
      { title: 'Go back up one folder', code: 'cd ..' },
      { title: 'Open the current folder in Finder', code: 'open .' },
      { title: 'Stop whatever is running', note: 'Hold Control and press C.' },
      { title: 'Clear the screen', code: 'clear' },
      { title: 'Find a file by name', code: 'find ~ -iname "*resume*"' },
      { title: 'Search inside files for a word', code: 'grep -ril "word" ~/Documents' },
    ],
  },
  {
    heading: 'Python',
    items: [
      { title: 'Is it installed?', note: 'On a Mac the command is python3, not python.', code: 'python3 --version' },
      { title: 'Run a Python file', note: 'Type python3 and a space, then drag the file into the window and press Enter.', code: 'python3 myscript.py' },
      { title: 'Try Python line by line', note: 'Type exit() to leave.', code: 'python3' },
      { title: 'Install a package', code: 'pip3 install requests' },
      { title: 'Make a clean project environment', code: 'python3 -m venv .venv && source .venv/bin/activate' },
    ],
  },
  {
    heading: 'Maigret (check where your own username shows up)',
    items: [
      { title: 'Install it', code: 'pip3 install maigret' },
      { title: 'Scan one of your own usernames', note: 'Only scan your own handles. Many hits on small foreign sites are false matches, so check the short list first.', code: 'maigret yourusername' },
      { title: 'Make the HTML report', code: 'maigret yourusername --html' },
      { title: 'Open the reports folder', code: 'open ~/reports' },
    ],
  },
  {
    heading: 'Git',
    items: [
      { title: 'See what changed', code: 'git status' },
      { title: 'Get the latest', code: 'git pull' },
      { title: 'Save your work', code: 'git add -A && git commit -m "what I changed"' },
      { title: 'Send it to GitHub', code: 'git push' },
    ],
  },
];
