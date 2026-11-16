import { test, expect } from 'claude-code/testing'
import { LOG_FORMAT, parseLog, readHistory, readIncoming, readOutgoing } from '../hooks/git/log'
import { scriptGit } from './helpers'

const commit = (fields: string[], files = ''): string => `\x1e${fields.join('\x1f')}\n${files === '' ? '' : `\n${files}\n`}`
const OUT =
  commit(['h1', 'h1s', 'p1 p2', 'Ana', '1800000000', 'HEAD -> main, origin/main', 'Merge x'], 'M\tsrc/a.ts\nR100\told.ts\tnew name.ts') +
  commit(['h2', 'h2s', '', 'Bia', '1700000000', '', 'first'])

test('parses commits with parents, refs and files', () => {
  expect(parseLog(OUT)).toEqual([
    {
      hash: 'h1',
      short: 'h1s',
      parents: ['p1', 'p2'],
      author: 'Ana',
      time: 1800000000,
      refs: ['HEAD -> main', 'origin/main'],
      subject: 'Merge x',
      files: [
        { status: 'M', path: 'src/a.ts' },
        { status: 'R', path: 'new name.ts' },
      ],
    },
    { hash: 'h2', short: 'h2s', parents: [], author: 'Bia', time: 1700000000, refs: [], subject: 'first', files: [] },
  ])
})

test('incoming needs an upstream', async () => {
  const { git, lines } = scriptGit(() => ({ stdout: OUT }))
  expect(await readIncoming(git, '/r', null)).toEqual([])
  expect(lines()).toEqual([])
  expect((await readIncoming(git, '/r', 'origin/main')).map(c => c.hash)).toEqual(['h1', 'h2'])
  expect(lines()).toEqual([`log ${LOG_FORMAT} --name-status -n50 HEAD..@{u}`])
})

test('outgoing: past the upstream; with none or one gone, the commits on no remote; nothing without a remote', async () => {
  const branch = { head: 'main', oid: 'abc', upstream: 'origin/main', isGone: false, ahead: 2, behind: 0 }
  const tracked = scriptGit(() => ({ stdout: OUT }))
  expect(await readOutgoing(tracked.git, '/r', branch, true)).toMatchObject({ ahead: 2, commits: [{ hash: 'h1' }, { hash: 'h2' }] })
  expect(tracked.lines()).toEqual([`log ${LOG_FORMAT} --name-status -n50 @{u}..HEAD`])
  const counted = (args: readonly string[]) => (args[0] === 'rev-list' ? { stdout: '2\n' } : { stdout: OUT })
  for (const local of [{ ...branch, upstream: null, ahead: 0 }, { ...branch, isGone: true, ahead: 0 }]) {
    const untracked = scriptGit(counted)
    expect(await readOutgoing(untracked.git, '/r', local, true)).toMatchObject({ ahead: 2, commits: [{ hash: 'h1' }, { hash: 'h2' }] })
    expect(untracked.lines()).toEqual(['rev-list --count HEAD --not --remotes', `log ${LOG_FORMAT} --name-status -n50 HEAD --not --remotes`])
  }
  const alone = scriptGit(counted)
  expect(await readOutgoing(alone.git, '/r', { ...branch, upstream: null, ahead: 0 }, false)).toEqual({ ahead: 0, commits: [] })
  expect(alone.lines()).toEqual([])
  const sent = scriptGit(counted)
  expect(await readOutgoing(sent.git, '/r', { ...branch, ahead: 0 }, true)).toEqual({ ahead: 0, commits: [] })
  expect(sent.lines()).toEqual([])
})

test('history pages through HEAD and the upstream', async () => {
  const { git, lines } = scriptGit(() => ({ stdout: OUT }))
  const commits = await readHistory(git, '/r', 'origin/main', 50)
  expect(commits[0]).toEqual({ hash: 'h1', short: 'h1s', parents: ['p1', 'p2'], author: 'Ana', time: 1800000000, refs: ['HEAD -> main', 'origin/main'], subject: 'Merge x' })
  expect(lines()).toEqual([`log --topo-order ${LOG_FORMAT} -n50 --skip=50 --ignore-missing HEAD @{u}`])
  const empty = scriptGit(() => ({ exitCode: 128, stderr: "fatal: your current branch 'main' does not have any commits yet" }))
  expect(await readHistory(empty.git, '/r', null, 0)).toEqual([])
})
