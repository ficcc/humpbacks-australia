import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export type PrivateKind = 'email' | 'local-path' | 'token';

const EMAIL = /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/gi;
const ALLOWED_EMAIL = /(@users\.noreply\.github\.com|^noreply@anthropic\.com)$/i;
const LOCAL_PATH = /[a-z]:[\\/]+users[\\/]+\w|\/(?:home|Users)\/\w+\//i;
const TOKEN = /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_\w{30,}|sk-[A-Za-z0-9-]{20,}|AKIA[A-Z0-9]{16})\b/;

export function findPrivate(text: string): PrivateKind[] {
  const found: PrivateKind[] = [];
  if ((text.match(EMAIL) ?? []).some((e) => !ALLOWED_EMAIL.test(e))) found.push('email');
  if (LOCAL_PATH.test(text)) found.push('local-path');
  if (TOKEN.test(text)) found.push('token');
  return found;
}

export function allowedPerson(name: string, role: 'author' | 'committer'): boolean {
  return name === 'humpback-site' || name === 'github-actions[bot]' || (role === 'committer' && name === 'GitHub');
}

const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 28 });

function dataFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => join(f.parentPath, f.name));
}

/** Prints where a problem is and what kind, never the text itself: logs on public repositories are public. */
function main(): void {
  const problems: string[] = [];
  const tracked = git('ls-files', '-z', '--cached', '--others', '--exclude-standard').split('\0').filter(Boolean);
  const files = [...new Set([...tracked, ...dataFiles('site/public/data')])].filter((f) => existsSync(f));
  for (const file of files) {
    for (const kind of findPrivate(readFileSync(file, 'utf8'))) problems.push(`${file}: ${kind}`);
  }
  const commits = git('log', '--all', '--format=%H%x1f%an%x1f%ae%x1f%cn%x1f%ce%x1f%B%x1e').split('\x1e').map((c) => c.trim()).filter(Boolean);
  for (const commit of commits) {
    const [hash = '', author = '', authorEmail = '', committer = '', committerEmail = '', message = ''] = commit.split('\x1f');
    const at = `commit ${hash.slice(0, 7)}`;
    if (!allowedPerson(author, 'author')) problems.push(`${at}: author name`);
    if (!allowedPerson(committer, 'committer')) problems.push(`${at}: committer name`);
    for (const kind of findPrivate(`${authorEmail}\n${committerEmail}\n${message}`)) problems.push(`${at}: ${kind}`);
  }
  if (problems.length > 0) {
    console.error(problems.join('\n'));
    process.exit(1);
  }
  console.log(`nothing private found in ${files.length} files and ${commits.length} commits`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
