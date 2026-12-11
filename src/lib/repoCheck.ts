// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Repo visibility checker: is a GitHub repo public or private? Uses GitHub's public API with no sign-in,
// so a repo that answers is public; a 404 means private or it doesn't exist (GitHub doesn't say which).

export type RepoVisibility =
  | { kind: 'public'; fullName: string; description: string | null; archived: boolean }
  | { kind: 'hidden'; fullName: string }
  | { kind: 'limited' };

/** Accepts "owner/repo", "github.com/owner/repo" or a full URL. */
export function parseRepo(input: string): { owner: string; repo: string } | null {
  const m = input.trim().replace(/\.git$/i, '').match(/^(?:https?:\/\/)?(?:www\.)?(?:github\.com\/)?([\w.-]+)\/([\w.-]+?)(?:[/?#].*)?$/i);
  return m ? { owner: m[1], repo: m[2] } : null;
}

export async function checkRepo(input: string): Promise<RepoVisibility> {
  const p = parseRepo(input);
  if (!p) throw new Error('Type it like owner/repo, or paste the GitHub link.');
  const fullName = `${p.owner}/${p.repo}`;
  const r = await fetch(`https://api.github.com/repos/${p.owner}/${p.repo}`, { headers: { Accept: 'application/vnd.github+json' } });
  if (r.status === 404) return { kind: 'hidden', fullName };
  if (r.status === 403 || r.status === 429) return { kind: 'limited' };
  if (!r.ok) throw new Error("GitHub didn't answer. Try again in a moment.");
  const j = await r.json();
  return { kind: 'public', fullName: j.full_name ?? fullName, description: j.description ?? null, archived: !!j.archived };
}
