// node --test .github/scripts/upstream-watch.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { main, report, TITLE_PREFIX } from './upstream-watch.mjs';

const record = { repository: 'up/stream', branch: 'main', synced: 'a'.repeat(40), date: '2026-12-10' };
const commit = (n) => ({ sha: String(n).repeat(40).slice(0, 40), commit: { author: { name: 'Jeremy', date: '2026-12-1' + n + 'T00:00:00Z' }, message: `Change ${n} with *stars*\n\nbody` } });

/** A fake of both servers: GitHub's compare for upstream, and this repository's issues. */
function world({ ahead = 0, compareStatus = 200, issues = [], refuse = 0 } = {}) {
  const calls = [];
  const state = { issues: issues.map((i, k) => ({ number: k + 1, state: 'open', ...i })) };
  const reply = (status, json) => ({ status, ok: status >= 200 && status < 300, text: async () => JSON.stringify(json) });
  const fetchImpl = async (url, { method = 'GET', body } = {}) => {
    const u = new URL(url); calls.push(`${method} ${u.pathname}`);
    if (u.pathname.includes('/compare/')) return compareStatus === 200 ? reply(200, { ahead_by: ahead, behind_by: 0, commits: Array.from({ length: ahead }, (_, k) => commit(k + 1)) }) : reply(compareStatus, { message: 'Not Found' });
    if (refuse) return reply(refuse, { message: 'no' });
    if (u.searchParams.has('type')) return reply(422, { message: 'Validation Failed' });   // GitHub refuses ?type=issues
    if (method === 'GET') return reply(200, state.issues.filter((i) => i.state === 'open'));
    if (method === 'POST') { const i = { number: state.issues.length + 1, state: 'open', ...JSON.parse(body) }; state.issues.push(i); return reply(201, i); }
    const i = state.issues.find((x) => u.pathname.endsWith('/' + x.number)); Object.assign(i, JSON.parse(body)); return reply(200, i);
  };
  return { calls, state, fetchImpl };
}
const dir = mkdtempSync(path.join(os.tmpdir(), 'upstream-watch-'));
test.after(() => rmSync(dir, { recursive: true, force: true }));
const file = path.join(dir, 'record.json'); writeFileSync(file, JSON.stringify(record));
const run = async (w, argv = []) => { const out = []; const code = await main({ argv, env: { UPSTREAM_RECORD: file, REPO_API: 'https://forge.test/api/v1', REPO: 'me/fork', REPO_TOKEN: 't' }, log: (l) => out.push(l), fetchImpl: w.fetchImpl }); return { code, out: out.join('\n') }; };

test('level with upstream and no issue: nothing is written', async () => {
  const w = world(); const r = await run(w);
  assert.equal(r.code, 0); assert.match(r.out, /Level with up\/stream main at aaaaaaa/); assert.equal(w.state.issues.length, 0);
  assert.ok(!w.calls.some((c) => /^(POST|PATCH)/.test(c)));
});
test('upstream is ahead: one issue is opened, newest commit first, markdown escaped', async () => {
  const w = world({ ahead: 3 }); const r = await run(w);
  assert.equal(r.code, 0); assert.match(r.out, /opened issue #1/);
  const [i] = w.state.issues;
  assert.equal(i.title, `${TITLE_PREFIX} 3 new commits on up/stream main`);
  assert.match(i.body, /\*\*3 commits\*\* ahead/); assert.match(i.body, /compare\/a{40}\.\.\.main/);
  assert.ok(i.body.indexOf('Change 3') < i.body.indexOf('Change 1')); assert.match(i.body, /with \\\*stars\\\*/); assert.doesNotMatch(i.body, /\nbody/);
});
test('the same news twice leaves the issue alone; more commits update it; one commit is singular', async () => {
  const w = world({ ahead: 2 }); await run(w);
  const again = await run(w); assert.match(again.out, /already says so/); assert.equal(w.calls.filter((c) => c.startsWith('PATCH')).length, 0);
  const more = world({ ahead: 5, issues: [{ title: w.state.issues[0].title, body: w.state.issues[0].body }] });
  assert.match((await run(more)).out, /updated issue #1/); assert.match(more.state.issues[0].title, /5 new commits/); assert.equal(more.state.issues.length, 1);
  assert.equal(report(record, { ahead: 1, commits: [] }).title, `${TITLE_PREFIX} 1 new commit on up/stream main`);
});
test('caught up: the open issue is closed; other issues and pull requests are not touched', async () => {
  const w = world({ issues: [{ title: `${TITLE_PREFIX} 4 new commits on up/stream main`, body: 'x' }, { title: 'A bug', body: 'y' }, { title: `${TITLE_PREFIX} a pull request that updates the record`, body: 'z', pull_request: { merged: false } }] });
  const r = await run(w); assert.equal(r.code, 0); assert.match(r.out, /closed #1/);
  assert.deepEqual(w.state.issues.map((i) => i.state), ['closed', 'open', 'open']);
});
test('a dry run reports and writes nothing', async () => {
  const w = world({ ahead: 2 }); const r = await run(w, ['--dry-run']);
  assert.equal(r.code, 0); assert.match(r.out, /2 new commits/); assert.match(r.out, /dry run/); assert.deepEqual(w.calls.filter((c) => !c.includes('/compare/')), []);
});
test('issues cannot be written: exit 1 with the list when there is news, 0 when there is none', async () => {
  const news = await run(world({ ahead: 2, refuse: 403 })); assert.equal(news.code, 1); assert.match(news.out, /2 new commits/); assert.match(news.out, /could not be written/);
  assert.equal((await run(world({ refuse: 404 }))).code, 0);
});
test('the sync point is gone from the branch: said plainly', async () => {
  const w = world({ compareStatus: 404 }); const r = await run(w);
  assert.equal(r.code, 0); assert.match(w.state.issues[0].title, /sync point is no longer on up\/stream main/);
});
test('GitHub itself failing is an error, not "level"', async () => {
  await assert.rejects(run(world({ compareStatus: 500 })), /compare for up\/stream failed: HTTP 500/);
});
