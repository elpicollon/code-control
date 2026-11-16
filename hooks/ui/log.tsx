import type { CommitFile, RepoSnapshot } from '../../types'
import { computeLanes } from '../git/lanes'
import { PAGE } from '../git/log'
import { commitUrlOf } from '../git/refs'
import { ago } from '../i18n'
import { basename, dirname } from '../paths'
import { DiffBlock } from './diff'
import { ROW, STEP, rowSvg, rowText } from './graph'
import { across, type Actions, type Kit, type PaneModel } from './kit'
import { GRAY, graphIcon, incomingIcon, outgoingIcon } from './icons'
import { FitNote, Icon, Pill, ROW_HOVER, SectionHead, TextAct } from './marks'

// One line a file: the status, the name to press for its diff, the folder dim and cut at its start.
const FileList = (kit: Kit, model: PaneModel, actions: Actions, scope: 'in' | 'out' | 'hist', repo: string, hash: string, files: readonly CommitFile[]) => {
  const { Box, Text, Button } = kit
  return (
    <Box flexDirection="column" marginLeft={across(kit, 2)}>
      {files.map(f => {
        const key = `cfile|${repo}|${hash}|${f.path}`
        const content = model.details.diffs[key]
        return (
          <Box key={`${scope}:cfilerow|${repo}|${hash}|${f.path}`} flexDirection="column">
            <Box flexDirection="row" gap={across(kit, 1)}>
              <Text dimColor>{f.status}</Text>
              <Button key={`${scope}:${key}`} plain label={basename(f.path)} onPress={() => void actions.toggleCommitFile(repo, hash, f.path)} />
              <Text dimColor wrap="truncate-start">
                {dirname(f.path)}
              </Text>
            </Box>
            {content === undefined ? null : DiffBlock(kit, model, content, f.path)}
          </Box>
        )
      })}
    </Box>
  )
}

// A commit's short hash, as a link to its page on the remote repository's site where the remote has one
// (Azure DevOps, GitHub, GitLab, Bitbucket and the like), dim text otherwise; in the monospaced face
// where the engine takes it.
const CommitLink = (kit: Kit, s: RepoSnapshot, hash: string, short: string) => {
  const { Box, Text, Link } = kit
  if (!kit.isRich) {
    return (
      <Box flexShrink={0}>{s.webUrl === null ? <Text dimColor>{short}</Text> : <Link href={commitUrlOf(s.webUrl, hash)} label={short} />}</Box>
    )
  }
  return (
    <Box flexShrink={0}>
      {s.webUrl === null ? (
        <Text dimColor mono>
          {short}
        </Text>
      ) : (
        <Link href={commitUrlOf(s.webUrl, hash)}>
          <Text mono>{short}</Text>
        </Link>
      )}
    </Box>
  )
}

// A commit's subject, cut at its end, the button that shows the files it changed under it.
const Subject = (kit: Kit, key: string, subject: string, onPress: () => void) => {
  const { Box, Button } = kit
  return (
    <Box flexShrink={1} minWidth={0} overflow="hidden">
      <Button key={key} plain label={subject} onPress={() => onPress()} />
    </Box>
  )
}

const INCOMING_SHOWN = 10
const HISTORY_SHOWN = 20

// The commits to pull (`in`) or to send (`out`): collapsed to its title until opened, with how many. A
// row is one line: the short hash, the subject (pressed for the files) cut at its end and the short date;
// no author. The first ten show, the rest behind their own button.
const CommitsView = (kit: Kit, model: PaneModel, actions: Actions, s: RepoSnapshot, side: 'in' | 'out') => {
  const total = side === 'in' ? s.branch.behind : s.branch.ahead
  if (total === 0) return null
  const { Box, Text } = kit
  const { t } = model
  const repo = s.repo.path
  const commits = side === 'in' ? s.incoming : (s.outgoing ?? [])
  const title = t(side === 'in' ? 'incomingSection' : 'outgoingSection')
  const sectionKey = `section|${repo}|${side === 'in' ? 'incoming' : 'outgoing'}`
  const isOpen = model.ui.open[sectionKey] === true
  const moreKey = `${side}more|${repo}`
  const expanded = model.ui.open[moreKey] === true
  const loaded = commits.length
  const shown = expanded && model.listCap === undefined ? commits : commits.slice(0, Math.min(INCOMING_SHOWN, model.listCap ?? INCOMING_SHOWN))
  return (
    <Box key={`${side}block|${repo}`} flexDirection="column">
      {SectionHead(kit, t, sectionKey, title, isOpen, () => void actions.toggle(sectionKey, isOpen), {
        icon: Icon(kit, side === 'in' ? incomingIcon : outgoingIcon, title, 16),
        end: Pill(kit, String(total), GRAY, t(side === 'in' ? 'stateBehind' : 'stateAhead', { n: total })),
        columns: model.columns,
      })}
      {isOpen ? (
        <Box flexDirection="column" paddingLeft={across(kit, 2)}>
          {shown.map(c => {
            const key = `${side}|${repo}|${c.hash}`
            const filesOpen = model.ui.open[key] === true
            return (
              <Box key={`${side}row|${key}`} flexDirection="column">
                <Box key={`${side}line|${key}`} flexDirection="row" alignItems="center" gap={across(kit, 1)} hover={{ backgroundColor: ROW_HOVER }}>
                  {CommitLink(kit, s, c.hash, c.short)}
                  {Subject(kit, key, c.subject, () => void actions.toggle(key, filesOpen))}
                  <Box flexGrow={1} />
                  <Box flexShrink={0}>
                    <Text dimColor>{ago(t, c.time, model.now)}</Text>
                  </Box>
                </Box>
                {filesOpen ? FileList(kit, model, actions, side, repo, c.hash, c.files) : null}
              </Box>
            )
          })}
          {model.listCap !== undefined && shown.length < loaded
            ? FitNote(kit, t('cutList', { shown: shown.length, total: loaded }))
            : loaded > INCOMING_SHOWN
              ? TextAct(kit, moreKey, t('moreCommits', { n: loaded - INCOMING_SHOWN }), () => void actions.toggle(moreKey, expanded))
              : null}
          {expanded && model.listCap === undefined && total > loaded ? <Text dimColor>{t('showingOf', { shown: loaded, total })}</Text> : null}
        </Box>
      ) : model.closedToFit?.has(sectionKey) === true ? (
        <Box paddingLeft={across(kit, 2)}>{FitNote(kit, t('cutBlock'))}</Box>
      ) : null}
    </Box>
  )
}

export const IncomingView = (kit: Kit, model: PaneModel, actions: Actions, s: RepoSnapshot) => CommitsView(kit, model, actions, s, 'in')
// What a commit made here left in it, files and all, once it is out of Changes, until it is sent.
export const OutgoingView = (kit: Kit, model: PaneModel, actions: Actions, s: RepoSnapshot) => CommitsView(kit, model, actions, s, 'out')

// Collapsed to its title until opened; only for a repository with a commit. A row is the graph, the
// short hash (pressed for the files), the refs and subject cut at their end, the short date.
export const HistoryView = (kit: Kit, model: PaneModel, actions: Actions, s: RepoSnapshot) => {
  if (s.branch.oid === null) return null
  const { Box, Text, Svg } = kit
  const { t } = model
  const repo = s.repo.path
  const key = `history|${repo}`
  const isOpen = model.ui.open[key] === true
  const commits = isOpen ? (model.details.history[repo] ?? []) : []
  // The lanes need every commit read; the first rows show, the rest behind their own button, as each row
  // weighs on a drawing the surface bounds.
  const rows = computeLanes(commits)
  const moreKey = `histmore|${repo}`
  const expanded = model.ui.open[moreKey] === true
  const shownRows = expanded && model.listCap === undefined ? rows : rows.slice(0, Math.min(HISTORY_SHOWN, model.listCap ?? HISTORY_SHOWN))
  return (
    <Box key={`histblock|${repo}`} flexDirection="column">
      {SectionHead(kit, t, key, t('historySection'), isOpen, () => void actions.toggleHistory(repo), { icon: Icon(kit, graphIcon, t('historySection'), 16), columns: model.columns })}
      {isOpen ? (
        <Box flexDirection="column" paddingLeft={across(kit, 2)}>
          {shownRows.map((row, i) => {
            const c = commits[i]
            if (c === undefined) return null
            const filesKey = `commit|${repo}|${c.hash}`
            const files = model.ui.open[filesKey] === true ? model.details.commitFiles[filesKey] : undefined
            return (
              <Box key={`hist|${filesKey}`} flexDirection="column">
                <Box key={`histline|${filesKey}`} flexDirection="row" alignItems="center" gap={across(kit, 1)} hover={{ backgroundColor: ROW_HOVER }}>
                  {Svg === undefined ? <Text color="subtle">{rowText(row)}</Text> : <Svg source={rowSvg(row)} alt={c.short} width={row.width * STEP} height={ROW} />}
                  {CommitLink(kit, s, c.hash, c.short)}
                  {c.refs.length > 0 ? (
                    <Text bold color="suggestion" wrap="truncate-end">
                      {`[${c.refs.join(', ')}]`}
                    </Text>
                  ) : null}
                  {Subject(kit, filesKey, c.subject, () => void actions.toggleCommit(repo, c.hash))}
                  <Box flexGrow={1} />
                  <Box flexShrink={0}>
                    <Text dimColor>{ago(t, c.time, model.now)}</Text>
                  </Box>
                </Box>
                {files === undefined ? null : FileList(kit, model, actions, 'hist', repo, c.hash, files)}
              </Box>
            )
          })}
          {shownRows.length < rows.length ? (
            model.listCap === undefined ? (
              TextAct(kit, moreKey, t('moreCommits', { n: rows.length - shownRows.length }), () => void actions.toggle(moreKey, expanded))
            ) : (
              FitNote(kit, t('cutList', { shown: shownRows.length, total: rows.length }))
            )
          ) : commits.length > 0 && commits.length % PAGE === 0 ? (
            TextAct(kit, `loadmore|${repo}`, t('loadMore'), () => void actions.loadMore(repo))
          ) : null}
        </Box>
      ) : model.closedToFit?.has(key) === true ? (
        <Box paddingLeft={across(kit, 2)}>{FitNote(kit, t('cutBlock'))}</Box>
      ) : null}
    </Box>
  )
}
