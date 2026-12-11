// Has upstream moved since this fork's last sync? (.github/workflows/upstream-watch.yml)
//
//   node .github/scripts/upstream-watch.mjs            report, and open / update / close the tracking issue
//   node .github/scripts/upstream-watch.mjs --dry-run  report only
//
// Reads .github/upstream-sync.json ({ repository, branch, synced }) and asks GitHub how far upstream's
// branch is ahead of `synced`. When it is ahead, one open issue in THIS repository carries the list
// ("Upstream sync: N new commits …"); it is updated as upstream moves and closed once the record
// catches up. If the issue cannot be written (no token, a token without issue rights, issues turned
// off), the script exits 1 with the list instead, so the scheduled run itself shows red.
//
// Environment (the workflow sets these; all optional for a dry run):
//   REPO_API    this server's API base        ($GITHUB_API_URL: https://api.github.com, or <forgejo>/api/v1)
//   REPO        this repository, owner/name   ($GITHUB_REPOSITORY)
//   REPO_TOKEN  a token that may write issues here
//   UPSTREAM_API  GitHub's API base for the upstream repository (default https://api.github.com)
//   UPSTREAM_TOKEN  optional, only to lift GitHub's anonymous rate limit
// Zero dependencies; Node 18+ (global fetch).
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const TITLE_PREFIX = 'Upstream sync:';
const HERE = path.dirname(fileURLToPath(import.meta.url));

async function api(base, route, { token, method = 'GET', body, fetchImpl = fetch } = {}) {
  const headers = { Accept: 'application/json', 'User-Agent': 'prism-upstream-watch' };
  if (token) headers.Authorization = `token ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetchImpl(base.replace(/\/$/, '') + route, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  return { status: res.status, ok: res.ok, json, text: text.slice(0, 300) };
}

/** { ahead, commits: [{ sha, date, author, subject }], head } or { gone: true } when `synced` is no longer on the branch. */
export async function upstreamState(record, { upstreamApi = 'https://api.github.com', token, fetchImpl } = {}) {
  const r = await api(upstreamApi, `/repos/${record.repository}/compare/${record.synced}...${encodeURIComponent(record.branch)}`, { token, fetchImpl });
  if (r.status === 404) return { gone: true };
  if (!r.ok) throw new Error(`GitHub compare for ${record.repository} failed: HTTP ${r.status} ${r.text}`);
  const commits = (r.json.commits || []).map((c) => ({
    sha: c.sha, date: (c.commit?.author?.date || '').slice(0, 10), author: c.commit?.author?.name || '',
    subject: String(c.commit?.message || '').split('\n')[0].slice(0, 120),
  }));
  // The compare API lists at most 250 commits; ahead_by is the true count.
  return { ahead: r.json.ahead_by ?? commits.length, behind: r.json.behind_by ?? 0, commits, head: commits.at(-1)?.sha || record.synced };
}

export function report(record, state) {
  const short = (s) => String(s).slice(0, 7);
  const web = `https://github.com/${record.repository}`;
  if (state.gone) {
    return { title: `${TITLE_PREFIX} the sync point is no longer on ${record.repository} ${record.branch}`,
      body: `\`${short(record.synced)}\` (.github/upstream-sync.json) is not an ancestor of [${record.repository}](${web}) \`${record.branch}\` any more: upstream rewrote its history, or the record is wrong. Compare by hand and correct the record.` };
  }
  if (!state.ahead) return null;
  const n = state.ahead, s = n === 1 ? '' : 's';
  const rows = state.commits.slice(-40).reverse().map((c) => `- [\`${short(c.sha)}\`](${web}/commit/${c.sha}) ${c.date} ${c.author}: ${c.subject.replace(/([\\`*_<>|[\]])/g, '\\$1')}`);
  const more = n > rows.length ? `\n- … and ${n - rows.length} older` : '';
  return { title: `${TITLE_PREFIX} ${n} new commit${s} on ${record.repository} ${record.branch}`,
    body: `[${record.repository}](${web}) \`${record.branch}\` is **${n} commit${s}** ahead of this fork's last sync (\`${short(record.synced)}\`, ${record.date || 'date not recorded'}). [Compare](${web}/compare/${record.synced}...${record.branch}).\n\n${rows.join('\n')}${more}\n\nThe histories share no commits, so sync by cherry-picking, then set \`synced\` in \`.github/upstream-sync.json\` to the last commit brought over: this issue closes itself on the next run.\n\n<sub>Kept up to date by .github/workflows/upstream-watch.yml.</sub>` };
}

/** Open, update or close the one tracking issue. Returns what it did; throws Error with .cannotWrite when the server refuses. */
export async function track(wanted, { repoApi, repo, token, fetchImpl }) {
  const refuse = (r, what) => Object.assign(new Error(`cannot ${what} in ${repo}: HTTP ${r.status} ${r.text}`), { cannotWrite: true });
  // No `type=issues` filter: Forgejo takes it, GitHub answers 422 to it. Both list pull requests here too, each
  // marked with `pull_request`, and those are skipped below. (per_page is GitHub's page size, limit is Forgejo's.)
  const list = await api(repoApi, `/repos/${repo}/issues?state=open&per_page=100&limit=100`, { token, fetchImpl });
  if (!list.ok) throw refuse(list, 'list issues');
  const mine = (list.json || []).filter((i) => !i.pull_request && String(i.title).startsWith(TITLE_PREFIX));
  const [current, ...extra] = mine;
  if (!wanted) {
    for (const i of mine) {
      const r = await api(repoApi, `/repos/${repo}/issues/${i.number}`, { token, fetchImpl, method: 'PATCH', body: { state: 'closed' } });
      if (!r.ok) throw refuse(r, `close issue #${i.number}`);
    }
    return mine.length ? `closed #${mine.map((i) => i.number).join(', #')}: this fork is level with upstream` : 'level with upstream; no issue open';
  }
  for (const i of extra) await api(repoApi, `/repos/${repo}/issues/${i.number}`, { token, fetchImpl, method: 'PATCH', body: { state: 'closed' } });
  if (current) {
    if (current.title === wanted.title && current.body === wanted.body) return `issue #${current.number} already says so`;
    const r = await api(repoApi, `/repos/${repo}/issues/${current.number}`, { token, fetchImpl, method: 'PATCH', body: wanted });
    if (!r.ok) throw refuse(r, `update issue #${current.number}`);
    return `updated issue #${current.number}`;
  }
  const r = await api(repoApi, `/repos/${repo}/issues`, { token, fetchImpl, method: 'POST', body: wanted });
  if (!r.ok) throw refuse(r, 'open an issue');
  return `opened issue #${r.json?.number}`;
}

export async function main({ argv = process.argv.slice(2), env = process.env, log = console.log, fetchImpl } = {}) {
  const record = JSON.parse(await readFile(env.UPSTREAM_RECORD || path.join(HERE, '..', 'upstream-sync.json'), 'utf8'));
  const state = await upstreamState(record, { upstreamApi: env.UPSTREAM_API || undefined, token: env.UPSTREAM_TOKEN, fetchImpl });
  const wanted = report(record, state);
  log(wanted ? wanted.title : `Level with ${record.repository} ${record.branch} at ${record.synced.slice(0, 7)}.`);
  if (wanted) for (const c of (state.commits || []).slice(-40).reverse()) log(`  ${c.sha.slice(0, 7)} ${c.date} ${c.author}: ${c.subject}`);
  if (argv.includes('--dry-run')) { log('(dry run: no issue touched)'); return 0; }
  const repoApi = env.REPO_API || env.GITHUB_API_URL, repo = env.REPO || env.GITHUB_REPOSITORY;
  try {
    if (!repoApi || !repo) throw Object.assign(new Error('REPO_API / REPO are not set'), { cannotWrite: true });
    log(await track(wanted, { repoApi, repo, token: env.REPO_TOKEN, fetchImpl }));
    return 0;
  } catch (err) {
    if (!err.cannotWrite) throw err;
    log(`The tracking issue could not be written (${err.message}).`);
    // Nothing to report: fine. Something to report and nowhere to put it: the red run is the report.
    return wanted ? 1 : 0;
  }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) process.exit(await main());
