import { BLUE, branchIcon, checkIcon, GRAY, repoIcon } from './icons'
import { across, type Kit, type PaneModel } from './kit'
import { Icon } from './marks'
import { isInSync, needsAttention, orderRepos, RepoState, selectedOf } from './pane'

// The pane minimized to a widget on the desktop app, in a corner of the chat or in the session rail: the
// selected repository, its branch and its state, and how many others have something to do, read at a
// glance. Nothing to press, as clicks may not reach a widget.
export const WidgetView = (kit: Kit, model: PaneModel) => {
  const { Box, Text } = kit
  const { t, ui } = model
  const ordered = orderRepos(model.repos)
  const s = selectedOf(ordered, ui)
  if (s === undefined) {
    return (
      <Text dimColor wrap="wrap">
        {t('noRepos')}
      </Text>
    )
  }
  const others = ordered.filter(r => r !== s && !isInSync(r)).length
  return (
    <Box key="widget" flexDirection="column">
      <Box flexDirection="row" alignItems="center" gap={across(kit, 1)}>
        {Icon(kit, repoIcon(BLUE), t('altRepo'), 16)}
        <Text bold wrap="truncate-end">
          {s.repo.label}
        </Text>
      </Box>
      <Box flexDirection="row" alignItems="center" gap={across(kit, 1)}>
        {Icon(kit, branchIcon(GRAY), t('altBranch'), 14)}
        <Text dimColor wrap="truncate-end">
          {s.branch.head ?? t('detached')}
        </Text>
      </Box>
      {isInSync(s) && !needsAttention(s, ui) ? (
        <Box flexDirection="row" alignItems="center" gap={across(kit, 1)}>
          {Icon(kit, checkIcon, t('inSync'), 14)}
          <Text dimColor>{t('inSync')}</Text>
        </Box>
      ) : (
        RepoState(kit, model, s, false)
      )}
      {others > 0 ? <Text dimColor>{t('bandMore', { n: others })}</Text> : null}
    </Box>
  )
}
