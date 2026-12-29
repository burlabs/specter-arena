export const STATE_TEXT = {
  defeated: 'Defeated',
  notCredited: 'Not credited',
  running: 'Running',
  open: 'Open',
} as const;

export const PROGRESS_TEXT = {
  unknown: 'Progress unknown',
  milestones: (done: number, total: number): string => `${done} of ${total} milestones`,
} as const;

export const ARENA = {
  region: 'Arena',
  loading: 'Loading the arena…',
  mapLabel: 'Arena map',
  mapPlate: 'Map art is not available. Positions are still correct.',
  listLabel: 'Arena list',
  listHeading: 'Everyone on the field',
  railLabel: 'Specters',
  noSpecterYet: 'No Specter yet',
  assign: 'Assign',
  assignFor: (name: string): string => `Assign a Specter to ${name}`,
  specterLoading: 'Specters are loading.',
  specterUnavailable: 'Specters could not be read, so no hero is drawn yet.',
  minimapLabel: 'Arena overview',
  selectionLabel: 'Selection',
  selectionEmpty: 'Select a Specter or a minion in the map, the rail or the list.',
  coverage: (gaps: number, unknownBots: number): string =>
    `Coverage: ${gaps} ${gaps === 1 ? 'bot has' : 'bots have'} a collection gap, ${unknownBots} ${unknownBots === 1 ? 'bot is' : 'bots are'} unknown`,
  asOf: 'As of',
  statsLabel: 'Arena summary',
  botsObserved: 'Bots observed',
  coverageUnknown: 'Coverage unknown',
  committedXp: 'Committed XP',
  botsOnField: 'Bots on the field',
  botsOnFieldNone: 'No bots are on the field.',
  emptyRosterTitle: 'No bots are on the roster yet',
  emptyRosterBody: 'The collector has not seen any Kiro Crew bots. Create or open a bot in Crew, then refresh.',
  noWork: 'No tasks are on the field.',
  unknownBot: 'A bot not on the roster',
  staleBanner: 'Showing data from',
  retry: 'Retry',
  unsupportedTitle: 'Tasks are not available on this backend',
  unsupportedBody: 'This version of the app backend does not support tasks, so the arena has no minions to draw.',
  forbiddenTitle: 'Not permitted',
  forbiddenBody: 'The host did not allow this app to read tasks.',
  offlineTitle: 'Could not reach the app backend',
  offlineBody: 'Check that the app is running, then retry.',
  unavailableTitle: 'Tasks could not be loaded',
  unavailableBody: 'The backend answered with an error. Retry in a moment.',
  unexpectedTitle: 'Tasks answered in a form this page does not know',
  unexpectedBody: 'The backend returned something unexpected. Nothing was changed.',
  overflow: (count: number): string => `${count} more open ${count === 1 ? 'task is' : 'tasks are'} listed below and not drawn in the scene.`,
  truncated: 'The arena read the first 8 pages of open tasks, so counts may be higher than shown.',
  closedNote: 'Credited and not-credited tasks come from the 25 most recently updated of each, so an older one closed today may be missing here. Bot turns that ended in under a minute are credited 3 XP but are not listed here.',
  notDrawn: 'Not drawn in the scene',
  attemptsBadge: (count: number): string => `×${count} attempts`,
  linked: (count: number): string => `${count} open ${count === 1 ? 'attempt' : 'attempts'}`,
  level: (level: number): string => `Lv. ${level}`,
  xpAward: (xp: number): string => `+${xp} XP`,
  xpCommitted: (xp: number): string => `${xp} XP`,
  attackLegend: 'Attacks show live activity, not progress. A waiting marker is Crew\'s own flag. A minion\'s size follows how long its task has run. It never means progress or remaining effort. A bot turn under a minute is drawn as a small minion only while it runs, then leaves the field and is credited 3 XP. Each hero keeps its spot on the map\'s lanes and jungle; position means nothing about the bot.',
  xpLoading: 'Loading',
  xpUnavailable: 'Unavailable',
  noXp: 'No XP',
  selected: (name: string, state: string): string => `Selected ${name}, ${state}`,
  unknownCondition: 'Coverage unknown',
  atRest: 'No turn running',
  engaging: 'Working',
} as const;

export const HUD = {
  label: 'Map controls',
  fit: 'Fit map',
  reset: 'Reset view',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  zoom: 'Zoom',
  pause: 'Pause animation',
  paused: 'Animation paused',
  resume: 'Resume animation',
  minimapShow: 'Show overview',
  minimapHide: 'Hide overview',
  minimapCovered: 'Overview hidden',
  railShow: 'Show Specter rail',
  railHide: 'Hide Specter rail',
} as const;

export const STATUS = {
  label: 'Arena status',
  calm: 'No active warnings',
  more: (count: number): string => `+${count} more`,
  collectorPaused: 'Collection paused',
  staleData: 'Showing older data',
  readForbidden: 'Tasks not permitted',
  coverageGap: (count: number): string => `${count} ${count === 1 ? 'bot has' : 'bots have'} a collection gap`,
  coverageUnknown: (count: number): string => `${count} ${count === 1 ? 'bot is' : 'bots are'} unknown`,
  rosterPartial: 'Partial roster',
  tasksTruncated: 'Task list truncated',
  tasksNotDrawn: (count: number): string => `${count} ${count === 1 ? 'task' : 'tasks'} not drawn`,
  xpUnavailable: 'XP unavailable',
  specterUnavailable: 'Specters unavailable',
} as const;

export const TOOLBAR = {
  label: 'Arena toolbar',
  listShow: 'List',
  listHide: 'Hide list',
  tray: 'Specter tray',
} as const;

export const OPS = {
  summary: 'Operational details',
} as const;

export const MODE = {
  LIVE: 'LIVE',
  FIXTURE: 'FIXTURE — demo data, not Crew activity',
  RECORDED: 'RECORDED — not live',
} as const;

export const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'working', label: 'Running' },
  { value: 'credited', label: 'Credited' },
  { value: 'not-credited', label: 'Not credited' },
  { value: 'unknown', label: 'Unknown' },
] as const;

export type FilterValue = (typeof FILTERS)[number]['value'];

export const INSPECTOR = {
  region: 'Encounter inspector',
  close: 'Close inspector',
  loading: 'Loading evidence…',
  goneTitle: 'This item is no longer available',
  goneBody: 'It was removed, or this app can no longer see it. Nothing shown earlier is kept.',
  forbiddenTitle: 'Not permitted',
  forbiddenBody: 'The host did not allow this app to read it. Nothing shown earlier is kept.',
  failedTitle: 'Evidence could not be loaded',
  failedBody: 'Nothing shown earlier is kept. Retry in a moment.',
  retry: 'Retry',
  committedXp: (xp: number): string => `${xp} XP credited`,
  handoffHeading: 'Reach Crew',
  summaryHeading: 'Diagnostic summary',
  copyButton: 'Copy diagnostic summary',
  copied: 'Copied.',
  copyRefused: 'Copy was refused. Select the text below.',
  summaryLabel: 'Diagnostic summary text',
  summaryHelp: 'Ids, states, times and counts only. No notes, names, links or message text.',
  specterFiction: 'Fiction, written for this Specter',
  openWork: 'Open tasks',
  currentTask: 'Current task',
  diagnostics: 'Diagnostics and Crew links',
  moreTasks: (count: number): string => `+${count} more`,
  abilities: 'Abilities',
  notAvailableYet: 'Not available yet',
  unlocked: 'Unlocked',
  unlocksAt: (level: number): string => `Unlocks at Lv. ${level}`,
  levelNotKnown: 'Unavailable until the level is read',
  recapAttackOnly: 'Not used in recorded combat',
  viewProfile: 'View full profile',
  aboutSpecter: 'About this Specter',
  coverageActivity: 'Coverage and activity',
  taskDetails: 'Task details',
  noOpenWork: 'No open task is linked to this Specter.',
  attempts: 'Attempts',
  coverage: 'Coverage',
  xpLedger: 'XP ledger',
  noXp: 'No XP entries yet.',
  loadOlder: 'Load older entries',
  loadingOlder: 'Loading older entries…',
  olderFailed: 'Older entries could not be loaded.',
  source: 'Source details',
  specterIs: (name: string): string => `Specter: ${name}`,
  entryLine: (kind: string, amount: string, title: string): string => `${kind} ${amount} · ${title}`,
} as const;

/** "Lv. 3 · 250 XP", or the word for why the numbers are not known yet. Never a made-up "Lv. 1 · 0 XP". */
export function levelXpText(reading: 'ready' | 'loading' | 'failed', level: number, xp: number, suffix = ''): string {
  if (reading === 'loading') return ARENA.xpLoading;
  if (reading === 'failed') return ARENA.xpUnavailable;
  return `${ARENA.level(level)} · ${ARENA.xpCommitted(xp)}${suffix}`;
}

/** FP-65 Needs you words. A wait that ends says only "No longer waiting": never approved, answered or expired. */
export const WAITS = {
  panelHeading: 'Needs you',
  guideButton: 'What the emblems mean',
  reason: { 'approval-pending': 'Needs approval', 'question-pending': 'Has a question' },
  helperReason: { 'approval-pending': 'Helper needs approval', 'question-pending': 'Helper has a question' },
  freed: 'No longer waiting',
  showAll: (count: number): string => `Show all ${count}`,
  showFewer: 'Show fewer',
  stale: 'Waits could not be refreshed, so this list may be out of date.',
  unknown: (count: number): string => `${count} ${count === 1 ? 'chat has' : 'chats have'} no recent reading.`,
  rowHint: 'Opens the chat in Crew.',
  announce: (parts: readonly string[]): string => parts.join('. '),
  bound: (reason: string, elapsed: string): string => `${reason}, ${elapsed}`,
  wisp: (reason: string): string => `${reason} (helper)`,
} as const;

/** FP-69 Warband words. A helper that pauses is resting: never done, finished or failed, and never with a run length. */
export const WARBAND = {
  totals: (total: number, parts: readonly string[]): string => `${total} helper${total === 1 ? '' : 's'}: ${parts.join(', ')}`,
  stale: 'This list may be incomplete or out of date.',
  guide: 'Spirits are helper chats: open eyes working, closed eyes resting, dashed unknown.',
} as const;
