import { McpPanel, type McpBulkActions } from './McpPanel.tsx'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  Button, IconChevronDownOutlineRegular, IconChevronRightOutlineRegular, IconCordisPluginOutlineRegular,
  IconEllipsisOutlineRegular, IconFolderOpenOutlineRegular, IconGlobeOutlineRegular, IconSearchOutlineRegular, IconSkillOutlineRegular,
  IconWarningOutlineRegular, Input, Menu, Pill,
  Tag, Toast, Tooltip, writeClipboard,
} from '@deepseek-ai/dsh-client-ui-primitives'
import type { Translate } from '@deepseek-ai/dsh-client-ui-slots'
import type {
  CatalogNode, CatalogPayload, Gate, GroupChild, GroupGate, HomeKind, LayerName, SkillRef,
} from './catalog-api.ts'
import { fetchCatalog, postCatalog, postConfig } from './catalog-api.ts'
import type { SkillHubKey } from './locales.ts'
import css from './SkillHubPanel.module.css'
import { refreshSkillAutocomplete } from './slash-refresh.ts'

export type SkillHubSurface = 'page' | 'popover'
type Copy = Translate<SkillHubKey>
type Node = CatalogNode | GroupChild
export type WorkspaceOption = { readonly id: string; readonly path: string; readonly title: string }
export function layerLabel(t: Copy, layer: LayerName): string {
  return t(layer === 'session' ? 'layer.session' : layer === 'project' ? 'layer.project' : 'layer.global')
}
/** Badge for a row whose effective gate was overridden below Global; undefined for the Global default. */
export function overrideLabel(t: Copy, layer: LayerName): string | undefined {
  return layer === 'project' ? t('override.project') : layer === 'session' ? t('override.session') : undefined
}
export function overrideHint(t: Copy, layer: LayerName): string | undefined {
  return layer === 'project' ? t('override.projectHint') : layer === 'session' ? t('override.sessionHint') : undefined
}
export function gateWord(t: Copy, gate: Gate | GroupGate): string {
  return t(gate === 'on' ? 'gate.on' : gate === 'off' ? 'gate.off' : 'gate.mixed')
}
const CHANGED_EVENT = 'dsh-skillhub:changed'
export function notifyCatalogChanged(layer: LayerName): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent<LayerName>(CHANGED_EVENT, { detail: layer }))
  if (typeof BroadcastChannel !== 'undefined') {
    const channel = new BroadcastChannel(CHANGED_EVENT)
    channel.postMessage(layer)
    channel.close()
  }
}
/** Keep mounted panels current, including other tabs and focused windows. */
export function useCatalogRefresh(reload: () => void | (() => void) | Promise<void>): void {
  const latest = useRef(reload)
  latest.current = reload
  useEffect(() => {
    let cleanup: (() => void) | undefined
    const changed = () => {
      cleanup?.()
      const next = latest.current()
      cleanup = typeof next === 'function' ? next : undefined
    }
    const visible = () => { if (document.visibilityState === 'visible') changed() }
    const channel = typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel(CHANGED_EVENT)
    if (channel) channel.onmessage = changed
    window.addEventListener(CHANGED_EVENT, changed)
    window.addEventListener('focus', visible)
    document.addEventListener('visibilitychange', visible)
    return () => {
      channel?.close()
      window.removeEventListener(CHANGED_EVENT, changed)
      window.removeEventListener('focus', visible)
      document.removeEventListener('visibilitychange', visible)
      cleanup?.()
    }
  }, [])
}
function brokenCopy(t: Copy, reason: { kind: string; target?: string }): string {
  if (reason.kind === 'missing-symlink-target') return reason.target === undefined ? t('broken.missing') : t('broken.missingNamed', { target: reason.target })
  if (reason.kind === 'empty-pack') return t('broken.empty')
  if (reason.kind === 'invalid-name') return t('broken.name')
  if (reason.kind === 'unreadable-skill') return t('broken.unreadable')
  if (reason.kind === 'invalid-frontmatter') return t('broken.frontmatter')
  if (reason.kind === 'symlink-cycle') return t('broken.cycle')
  return reason.kind
}
function homeLabel(t: Copy, home: HomeKind): string {
  return t(home === 'agent' ? 'home.agent' : home === 'dsh' ? 'home.dsh' : home === 'project-dsh' ? 'home.project-dsh' : 'home.project-agents')
}
/** Short, stable labels for the two user-home roots; project roots stay untruncated. */
function homePathHint(home: HomeKind): string | undefined {
  if (home === 'agent') return '~/.agents/skills'
  if (home === 'dsh') return '~/.dsh/skills'
  return undefined
}
function collectSkills(nodes: readonly Node[]): SkillRef[] {
  return nodes.flatMap(node => {
    if (node.kind === 'broken') return []
    if (node.kind === 'root-skill') return [node]
    return [...(node.skill ? [node.skill] : []), ...collectSkills(node.children)]
  })
}
function collectSkillIds(nodes: readonly Node[]): string[] { return collectSkills(nodes).map(skill => skill.id) }
function countBroken(nodes: readonly Node[]): number {
  let total = 0
  for (const node of nodes) {
    if (node.kind === 'broken') total += 1
    else if (node.kind !== 'root-skill') total += countBroken(node.children)
  }
  return total
}
function countSkills(nodes: readonly Node[]): { on: number; off: number } {
  const skills = collectSkills(nodes)
  const on = skills.filter(skill => skill.gate === 'on').length
  return { on, off: skills.length - on }
}
function gateFromCounts(counts: { on: number; off: number }): GroupGate {
  return counts.on > 0 && counts.off > 0 ? 'mixed' : counts.on > 0 ? 'on' : 'off'
}
function skillCountLabel(t: Copy, total: number): string { return t(total === 1 ? 'count.skillsOne' : 'count.skills', { n: total }) }
function folderChildren(node: Node): GroupChild[] {
  if (node.kind === 'broken' || node.kind === 'root-skill') return []
  return node.children.filter(child => child.kind === 'broken' || collectSkillIds([child]).length > 0)
}
function hasContent(node: Node): boolean {
  if (node.kind === 'broken' || node.kind === 'root-skill') return true
  return node.skill !== null || folderChildren(node).length > 0
}
function soleSkill(node: Node): SkillRef | null {
  if (node.kind === 'broken') return null
  if (node.kind === 'root-skill') return node
  return node.skill !== null && folderChildren(node).length === 0 ? node.skill : null
}
function packPrefix(name: string): string | undefined {
  const split = name.indexOf('-')
  return split < 2 ? undefined : name.slice(0, split)
}
function clusterFlatPacks(nodes: readonly CatalogNode[]): CatalogNode[] {
  type Member = Extract<CatalogNode, { kind: 'pack' | 'broken' }>
  const existing = new Set(nodes.map(node => node.name))
  const counts = new Map<string, number>()
  for (const node of nodes) {
    if (node.kind !== 'pack' && node.kind !== 'broken') continue
    const prefix = packPrefix(node.name)
    if (prefix !== undefined && !existing.has(prefix)) counts.set(prefix, (counts.get(prefix) ?? 0) + 1)
  }
  const buckets = new Map<string, Member[]>()
  const out: Array<CatalogNode | { kind: 'cluster'; prefix: string }> = []
  for (const node of nodes) {
    const prefix = packPrefix(node.name)
    if ((node.kind !== 'pack' && node.kind !== 'broken') || prefix === undefined || (counts.get(prefix) ?? 0) < 3) {
      out.push(node)
      continue
    }
    const list = buckets.get(prefix)
    if (list) list.push(node)
    else { buckets.set(prefix, [node]); out.push({ kind: 'cluster', prefix }) }
  }
  const result: CatalogNode[] = []
  for (const node of out) {
    if (node.kind !== 'cluster') { result.push(node); continue }
    const members = buckets.get(node.prefix)
    const first = members?.[0]
    if (!members || !first) continue
    const children = members.map(member => {
      const name = member.name.slice(node.prefix.length + 1)
      if (member.kind === 'broken') return { ...member, name }
      return { kind: 'group' as const, name, rel: member.name, home: member.home,
        path: member.path, gate: member.gate, skill: member.skill, children: member.children }
    })
    result.push({ kind: 'pack', id: `${first.home}:${node.prefix}`, name: node.prefix, home: first.home,
      path: first.path, link: { kind: 'directory' }, gate: gateFromCounts(countSkills(members)), skill: null, children })
  }
  return result
}
function nodeMatches(node: Node, needle: string): boolean {
  const text = node.kind === 'broken' ? `${node.name} ${node.reason.kind}`
    : node.kind === 'root-skill' ? `${node.name} ${node.description ?? ''}`
      : `${node.name} ${node.skill?.name ?? ''} ${node.skill?.description ?? ''}`
  return text.toLowerCase().includes(needle)
    || (node.kind !== 'broken' && node.kind !== 'root-skill' && node.children.some(child => nodeMatches(child, needle)))
}
export function GateSwitch(props: { gate: Gate | GroupGate; label: string; disabled: boolean; onChange: (on: boolean) => void }) {
  return <button type="button" className={css.switch} role="switch"
    aria-checked={props.gate === 'mixed' ? 'mixed' : props.gate === 'on'}
    aria-label={props.label} data-state={props.gate} disabled={props.disabled}
    onClick={() => props.onChange(props.gate !== 'on')}><span className={css.thumb} /></button>
}
type Toggle = (ids: readonly string[], on: boolean) => void
function SkillLeaf(props: {
  skill: SkillRef; label: string; disabled: boolean; t: Copy; onToggle: Toggle; showSource: boolean
}) {
  const { skill, t } = props
  const override = props.showSource ? overrideLabel(t, skill.source) : undefined
  const [copied, setCopied] = useState(false)
  const copySlash = () => {
    void writeClipboard(`/${skill.name} `).then(ok => {
      if (ok) { setCopied(true); window.setTimeout(() => setCopied(false), 1500) }
    })
  }
  const name = <span className={css.nameText}>{props.label}</span>
  return <div className={css.row} data-leaf="">
    <div className={css.cell}><div className={css.name}>
      {skill.description ? <Tooltip label={skill.description} side="top" maxWidth={320}>{name}</Tooltip> : name}
      {skill.collision ? <Tag tone="warning" className={css.tag}>{t('badge.collision')}</Tag> : null}
    </div></div>
    {override !== undefined ? <span className={css.src} title={overrideHint(t, skill.source)}>{override}</span> : null}
    <span className={css.grow} />
    <Tooltip label={copied ? t('copy.done') : t('copy.slash', { name: skill.name })} side="top">
      <button type="button" className={css.slash} aria-label={t('copy.slash', { name: skill.name })}
        data-copied={copied ? '' : undefined} onClick={copySlash}>/{skill.name}</button>
    </Tooltip>
    <GateSwitch gate={skill.gate} label={t('switch.skill', { name: props.label, state: gateWord(t, skill.gate) })}
      disabled={props.disabled} onChange={on => props.onToggle([skill.id], on)} />
  </div>
}

/** One source (or the project-skill group) as a bordered, collapsible card. */
function SourceCard(props: {
  label: string; title: string; titleHint?: string; path?: string; countText?: string
  open: boolean; onToggleOpen?: () => void; toggleLabel?: string
  headerExtra?: ReactNode; gate?: GroupGate; gateLabel?: string; onGate?: (on: boolean) => void; gateDisabled?: boolean
  dataAttrs?: Record<string, string>; children: ReactNode
}) {
  return <section className={css.card} aria-label={props.label} {...props.dataAttrs}>
    <div className={css.cardHead}>
      {props.onToggleOpen
        ? <button type="button" className={css.cardTitle} aria-expanded={props.open}
            aria-label={props.toggleLabel} title={props.titleHint} onClick={props.onToggleOpen}>
            <span className={css.groupName}>{props.title}</span>
            <IconChevronRightOutlineRegular size={12} className={css.cardChev} />
          </button>
        : <span className={css.cardTitleStatic}><span className={css.groupName}>{props.title}</span></span>}
      {props.path !== undefined ? <span className={css.path} title={props.titleHint}>{props.path}</span> : null}
      <span className={css.grow} />
      {props.countText !== undefined ? <span className={css.count}>{props.countText}</span> : null}
      {props.headerExtra ?? null}
      {props.gate !== undefined && props.onGate
        ? <GateSwitch gate={props.gate} label={props.gateLabel ?? props.label} disabled={props.gateDisabled === true} onChange={props.onGate} />
        : null}
    </div>
    {props.open ? <div className={css.cardBody}>{props.children}</div> : null}
  </section>
}

export function SkillHubPanel(props: {
  sessionId?: string; folder?: string; defaultLayer: LayerName; layers: readonly LayerName[]; surface: SkillHubSurface; t: Copy
  workspaces?: readonly WorkspaceOption[]
}) {
  const { sessionId, t } = props
  // Settings can pick any registered workspace; the composer chip is already
  // bound to its session's cwd and never receives the picker list.
  const [pickedFolder, setPickedFolder] = useState(() => props.workspaces?.[0]?.path ?? '')
  useEffect(() => {
    if (props.workspaces === undefined || props.workspaces.length === 0) return
    if (!props.workspaces.some(workspace => workspace.path === pickedFolder)) setPickedFolder(props.workspaces[0].path)
  }, [props.workspaces, pickedFolder])
  const folder = props.workspaces === undefined ? (props.folder ?? '') : pickedFolder
  const [layer, setLayer] = useState<LayerName>(props.defaultLayer)
  const [catalog, setCatalog] = useState<CatalogPayload>()
  const [error, setError] = useState<string>()
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [savingWorkspace, setSavingWorkspace] = useState(false)
  const [configError, setConfigError] = useState<string>()
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [notice, setNotice] = useState<{ key: SkillHubKey; seq: number }>()
  const [tab, setTab] = useState<'skills' | 'mcp'>('skills')
  const [mcpServerCount, setMcpServerCount] = useState<number>()
  const [mcpBulk, setMcpBulk] = useState<McpBulkActions>()
  const [moreOpen, setMoreOpen] = useState(false)
  const [workspaceOpen, setWorkspaceOpen] = useState(false)
  const pending = useRef(false)
  const generation = useRef(0)
  const inFlight = useRef(0)
  const noticeSeq = useRef(0)
  const key = JSON.stringify([layer, folder, sessionId])
  const activeKey = useRef(key)
  activeKey.current = key
  const canWriteSession = !!sessionId
  const canWriteProject = folder !== ''
  const layerReady = layer === 'global' || (layer === 'session' && canWriteSession) || (layer === 'project' && canWriteProject)
  const load = useCallback(async () => {
    const current = ++generation.current
    inFlight.current += 1
    setRefreshing(true)
    try {
      const next = await fetchCatalog(sessionId, folder === '' ? undefined : folder, layer)
      if (key === activeKey.current && current === generation.current) { setCatalog(next); setError(undefined) }
    } catch (caught) {
      if (key === activeKey.current && current === generation.current) setError(String(caught))
    } finally {
      inFlight.current -= 1
      if (inFlight.current === 0) setRefreshing(false)
    }
  }, [key, sessionId, folder, layer])
  // Keep the previous catalog mounted while the new layer's read is in flight:
  // clearing it here was what made switching 本对话/本项目/全局 flash.
  useEffect(() => { setError(undefined); void load() }, [load])
  useCatalogRefresh(load)
  const mutate = async (target: Record<string, unknown>, on: boolean) => {
    if (pending.current || !layerReady) return
    pending.current = true
    ++generation.current
    setBusy(true)
    setError(undefined)
    try {
      const next = await postCatalog('/toggle', { layer, ...target, ...(sessionId ? { sessionId } : {}), ...(folder ? { folder } : {}) })
      if (key === activeKey.current) {
        setCatalog(next)
      }
      notifyCatalogChanged(layer)
      let refreshed = true
      try { await refreshSkillAutocomplete() } catch (caught) {
        refreshed = false
        console.warn('[skillhub] Saved skills but autocomplete refresh failed:', caught)
      }
      if (key === activeKey.current) {
        noticeSeq.current += 1
        setNotice({ key: refreshed ? (on ? 'refresh.hintOn' : 'refresh.hintOff') : 'refresh.partial', seq: noticeSeq.current })
      }
    } catch (caught) {
      if (key === activeKey.current) setError(String(caught))
    } finally { pending.current = false; setBusy(false) }
  }
  const toggleIds: Toggle = (ids, on) => { if (ids.length) void mutate({ kind: 'ids', ids, on }, on) }
  const needle = query.trim().toLowerCase()
  const counts = useMemo(() => catalog ? countSkills(catalog.tree.flatMap(home => home.children)) : { on: 0, off: 0 }, [catalog])
  const allSkillCount = counts.on + counts.off
  const brokenCount = useMemo(() => catalog ? countBroken(catalog.tree.flatMap(home => home.children)) : 0, [catalog])
  const settingsMode = props.workspaces !== undefined
  const workspaceList = props.workspaces ?? []
  const workspaceItems = workspaceList.map(workspace => ({ id: workspace.path, label: workspace.title || workspace.path }))
  const selectedWorkspace = workspaceList.find(workspace => workspace.path === folder)
  const projectChildren = settingsMode && catalog !== undefined
    ? catalog.tree.filter(home => home.home === 'project-dsh' || home.home === 'project-agents').flatMap(home => home.children)
    : []
  const mergedProjectChildren = clusterFlatPacks(projectChildren).filter(hasContent).filter(node => needle === '' || nodeMatches(node, needle))
  const projectCounts = countSkills(projectChildren)
  const projectCount = projectCounts.on + projectCounts.off
  const showProjectGroup = settingsMode && catalog?.workspaceSkills === true && workspaceList.length > 0
  const showProjectGroupContent = showProjectGroup && (needle === '' || mergedProjectChildren.length > 0)
  const projectOpen = needle !== '' || (expanded['project-group'] ?? true)
  const visibleHomes = catalog === undefined ? [] : settingsMode
    ? catalog.tree.filter(home => home.home === 'agent' || home.home === 'dsh')
    : catalog.tree
  const filteredHomes = visibleHomes.map(home => ({
    home,
    children: clusterFlatPacks(home.children).filter(hasContent).filter(node => needle === '' || nodeMatches(node, needle)),
  })).filter(row => row.children.length > 0)
  const hasMatches = filteredHomes.length > 0 || (showProjectGroupContent && mergedProjectChildren.length > 0)
  const canBulk = layerReady && !busy && catalog !== undefined && allSkillCount > 0
  const moreDisabled = tab === 'mcp' ? mcpBulk === undefined || mcpBulk.disabled : !canBulk
  const moreItems = [
    { id: 'allOn', label: t('allOn'), disabled: moreDisabled },
    { id: 'allOff', label: t('allOff'), disabled: moreDisabled },
    ...(tab === 'skills' ? [{ id: 'refreshSlash', label: t('refresh.slash'), disabled: busy }] : []),
  ]
  const refreshSlash = async () => {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    let refreshed = true
    try { await refreshSkillAutocomplete() } catch (caught) {
      refreshed = false
      console.warn('[skillhub] Autocomplete refresh failed:', caught)
    } finally { pending.current = false; setBusy(false) }
    if (key === activeKey.current) {
      noticeSeq.current += 1
      setNotice({ key: refreshed ? 'refresh.done' : 'refresh.failed', seq: noticeSeq.current })
    }
  }
  const saveWorkspaceSetting = async (on: boolean) => {
    if (savingWorkspace) return
    setSavingWorkspace(true)
    setConfigError(undefined)
    try {
      await postConfig({ includeWorkspaceSkills: on })
      await load()
    } catch (caught) {
      setConfigError(String(caught))
    } finally {
      setSavingWorkspace(false)
    }
  }
  const onMoreSelect = (id: string) => {
    setMoreOpen(false)
    if (id === 'refreshSlash') { void refreshSlash(); return }
    if (id !== 'allOn' && id !== 'allOff') return
    if (tab === 'mcp') { if (id === 'allOn') mcpBulk?.allOn(); else mcpBulk?.allOff() }
    else void mutate({ kind: 'all', on: id === 'allOn' }, id === 'allOn')
  }
  const toggleHome = (homeKey: string) => setExpanded(current => ({ ...current, [homeKey]: !(current[homeKey] ?? true) }))
  const toggleProjectOpen = () => setExpanded(current => ({ ...current, 'project-group': !(current['project-group'] ?? true) }))
  const showScopeStrip = props.surface === 'page'
  return <div className={css.root} data-surface={props.surface} data-skillhub-panel="" aria-busy={busy || refreshing}>
    {showScopeStrip ? <div className={css.scopeStrip} role="note">
      <span className={css.scopeIcon}><IconGlobeOutlineRegular size={14} /></span>
      <span><b className={css.scopeTitle}>{t('settings.scope.title')}</b> · {t('settings.scope.desc')}</span>
    </div> : null}
    <div className={css.toolbar}>
      <div className={css.tabs} role="tablist" aria-label={t('tab.aria')}>
        <Pill role="tab" aria-selected={tab === 'skills'} active={tab === 'skills'} onClick={() => setTab('skills')}>
          <IconSkillOutlineRegular size={13} /><span>{t('tab.skills')}</span>
          {allSkillCount > 0 ? <span className={css.pillCount}>{allSkillCount}</span> : null}
        </Pill>
        <Pill role="tab" aria-selected={tab === 'mcp'} active={tab === 'mcp'} onClick={() => setTab('mcp')}>
          <IconCordisPluginOutlineRegular size={13} /><span>{t('tab.mcp')}</span>
          {mcpServerCount !== undefined && mcpServerCount > 0 ? <span className={css.pillCount}>{mcpServerCount}</span> : null}
        </Pill>
      </div>
      <div className={css.toolbarEnd}>
        {props.layers.length > 1 ? <div className={css.segment} role="radiogroup" aria-label={t('layer.aria')}>
          {props.layers.map(name => <button key={name} type="button" role="radio" aria-checked={layer === name}
            data-active={layer === name ? '' : undefined}
            disabled={busy || (name === 'session' && !canWriteSession) || (name === 'project' && !canWriteProject)}
            onClick={() => setLayer(name)}>{layerLabel(t, name)}</button>)}
        </div> : null}
        <Menu open={moreOpen} onClose={() => setMoreOpen(false)} onSelect={onMoreSelect} items={moreItems} align="end" compact portal
          anchor={<Button variant="ghost" size="sm" icon={<IconEllipsisOutlineRegular size={16} />} aria-label={t('more')} title={t('more')}
            onClick={() => setMoreOpen(value => !value)} />} />
      </div>
    </div>
    {configError !== undefined ? <p className={css.error} role="alert">
      {t('error.save', { error: configError })}
    </p> : null}
    {tab === 'mcp' ? <McpPanel surface={props.surface} layer={layer} sessionId={sessionId} folder={folder}
      canWriteSession={canWriteSession} canWriteProject={canWriteProject} layerReady={layerReady}
      onServerCountChange={setMcpServerCount} onBulkActions={setMcpBulk} t={t} /> : <>
      <label className={css.search}><Input className={css.field ?? ''} icon={<IconSearchOutlineRegular size={16} />}
        value={query} placeholder={t('search.placeholder')} aria-label={t('search.placeholder')}
        onChange={event => setQuery(event.currentTarget.value)} /></label>
      <div className={css.body} data-ud-check="skillhub-tree" data-ud-role="panel">
        {error !== undefined ? <div className={css.bannerRow}>
          <p className={css.error} role="alert">{t('error.load', { error })}</p>
          <Button variant="outline" size="sm" onClick={() => void load()}>{t('error.retry')}</Button>
        </div> : null}
        {catalog && catalog.collisions.length > 0 ? <p className={css.warn} role="status">
          {t('collision.warn')} {catalog.collisions.map(row => row.name).join(', ')}
        </p> : null}
        {catalog === undefined && error === undefined ? <div className={css.skeleton} aria-label={t('loading')}>
          <div className={css.skel} /><div className={css.skel} /><div className={css.skel} />
        </div> : null}
        {catalog !== undefined && allSkillCount === 0 && brokenCount === 0 && needle === '' ? <div className={css.emptyCard} data-ud-check="skillhub-skills-empty">
          <div className={css.emptyIcon}><IconSkillOutlineRegular size={28} /></div>
          <h4 className={css.emptyTitle}>{t('skills.empty.title')}</h4><p className={css.emptyDesc}>{t('skills.empty.desc')}</p>
        </div> : null}
        {filteredHomes.map(({ home, children }) => {
          const homeKey = `home:${home.home}`
          const homeOpen = needle !== '' || (expanded[homeKey] ?? true)
          const homeCounts = countSkills(home.children)
          const homeIds = collectSkillIds(home.children)
          const total = homeCounts.on + homeCounts.off
          const label = homeLabel(t, home.home)
          const homeGate = gateFromCounts(homeCounts)
          return <SourceCard key={home.home} label={label} title={label}
            titleHint={home.path} path={homePathHint(home.home)}
            countText={total > 0 ? skillCountLabel(t, total) : undefined}
            open={homeOpen} toggleLabel={t(homeOpen ? 'collapse' : 'expand', { name: label })} onToggleOpen={() => toggleHome(homeKey)}
            gate={total > 0 ? homeGate : undefined} gateLabel={t('switch.folder', { name: label, state: gateWord(t, homeGate) })}
            gateDisabled={!layerReady || busy || homeIds.length === 0} onGate={on => toggleIds(homeIds, on)}>
            {children.map(node => <TreeNode key={node.kind === 'root-skill' ? node.id : node.path} node={node}
              needle={needle} expanded={expanded} setExpanded={setExpanded}
              disabled={!layerReady || busy} t={t} onToggle={toggleIds} surface={props.surface} />)}
          </SourceCard>
        })}
        {showProjectGroupContent ? <SourceCard label={t('project.group')} title={t('project.group')}
          titleHint={selectedWorkspace?.path}
          countText={skillCountLabel(t, projectCount)} open={projectOpen}
          toggleLabel={t(projectOpen ? 'collapse' : 'expand', { name: t('project.group') })} onToggleOpen={toggleProjectOpen}
          dataAttrs={{ 'data-project-skills': '' }}
          headerExtra={<Menu open={workspaceOpen} onClose={() => setWorkspaceOpen(false)}
            onSelect={id => { setWorkspaceOpen(false); setPickedFolder(id) }} items={workspaceItems} align="end" compact portal
            anchor={<button type="button" className={css.workspaceSelect} aria-haspopup="menu" aria-expanded={workspaceOpen}
              aria-label={t('workspace.aria')} title={selectedWorkspace?.path ?? ''} onClick={() => setWorkspaceOpen(value => !value)}>
              <IconFolderOpenOutlineRegular size={14} />
              <span className={css.workspacePrefix}>{t('project.workspace')}</span>
              <span className={css.workspaceName}>{selectedWorkspace?.title || selectedWorkspace?.path || ''}</span>
              <IconChevronDownOutlineRegular size={14} />
            </button>} />}>
          {mergedProjectChildren.length === 0
            ? <p className={css.note}>{t(needle === '' ? 'project.empty' : 'empty.search')}</p>
            : mergedProjectChildren.map(node => <TreeNode key={node.kind === 'root-skill' ? node.id : node.path} node={node}
                needle={needle} expanded={expanded} setExpanded={setExpanded}
                disabled={!layerReady || busy} t={t} onToggle={toggleIds} surface={props.surface} />)}
          <p className={`${css.note} ${css.projectHint}`}>{t('project.hint')}</p>
        </SourceCard> : null}
        {needle !== '' && catalog !== undefined && !hasMatches
          ? <p className={css.noMatch} role="status">{t('empty.search')}</p> : null}
        {settingsMode ? <section className={css.card} data-ud-check="skillhub-workspace-setting">
          <div className={css.cardHead}>
            <span className={css.cardTitleStatic}><span className={css.groupName}>{t('settings.pluginOptions')}</span></span>
          </div>
          <div className={css.cardBody}>
            <div className={css.optionRow}>
              <div className={css.optionText}>
                <div className={css.optionTitle}>{t('workspace.settings.title')}</div>
                <div className={css.optionDesc}>{t('workspace.settings.desc')}</div>
              </div>
              <GateSwitch gate={catalog?.workspaceSkills === true ? 'on' : 'off'}
                label={t('switch.workspace', { state: gateWord(t, catalog?.workspaceSkills === true ? 'on' : 'off') })}
                disabled={catalog === undefined || savingWorkspace || busy}
                onChange={on => { void saveWorkspaceSetting(on) }} />
            </div>
          </div>
        </section> : null}
      </div>
    </>}
    {props.surface === 'popover' ? <div className={css.footer}>
      {tab === 'skills' ? <>
        <span>{t('footer.summary', { scope: layerLabel(t, layer), on: counts.on, off: counts.off })}</span>
        <span className={css.footerHint}>{t('footer.settingsHint')}</span>
      </> : <span className={css.footerHint}>{t('footer.settingsHint')}</span>}
    </div> : null}
    {notice ? <Toast key={notice.seq} text={t(notice.key)} onDone={() => setNotice(current => current?.seq === notice.seq ? undefined : current)} /> : null}
  </div>
}
function TreeNode(props: {
  node: Node; needle: string; expanded: Record<string, boolean>
  setExpanded: (next: Record<string, boolean> | ((current: Record<string, boolean>) => Record<string, boolean>)) => void
  disabled: boolean; t: Copy; onToggle: Toggle; surface: SkillHubSurface
}) {
  const { node, t } = props
  if (node.kind === 'broken') return <div className={`${css.row} ${css.broken}`} data-broken="">
    <div className={css.cell}><div className={css.name}>
      <span className={css.nameText}>{node.name}</span>
      <span className={css.brokenIcon}><IconWarningOutlineRegular size={13} /></span>
      <Tag tone="danger" className={css.tag}>{brokenCopy(t, node.reason)}</Tag>
    </div></div>
  </div>
  const leaf = soleSkill(node)
  if (leaf) return <SkillLeaf skill={leaf} label={node.name} disabled={props.disabled} t={t}
    onToggle={props.onToggle} showSource={props.surface === 'popover'} />
  if (node.kind === 'root-skill') return null
  const children = folderChildren(node)
  const ids = collectSkillIds([node])
  const key = node.path
  const open = props.needle !== '' || (props.expanded[key] ?? false)
  const toggleOpen = () => props.setExpanded(current => ({ ...current, [key]: !(current[key] ?? false) }))
  const visibleChildren = children.filter(child => props.needle === '' || nodeMatches(child, props.needle))
  return <>
    <div className={`${css.row} ${css.folderRow}`} data-folder={children.length ? '' : undefined}>
      {children.length ? <button type="button" className={css.foldChevron} aria-expanded={open}
        aria-label={t(open ? 'collapse' : 'expand', { name: node.name })} onClick={toggleOpen}>
        <IconChevronRightOutlineRegular size={12} /></button> : null}
      <div className={css.cell}><button type="button" className={css.nameBtn} onClick={toggleOpen} disabled={!children.length}
        aria-expanded={children.length ? open : undefined}>
        <span className={css.name}><span className={css.nameText}>{node.name}</span>
          {ids.length > 1 ? <Tag tone="quiet" className={css.tag}>{skillCountLabel(t, ids.length)}</Tag> : null}
        </span>
      </button></div>
      <span className={css.grow} />
      <GateSwitch gate={node.gate}
        label={t('switch.folder', { name: node.name, state: gateWord(t, node.gate) })}
        disabled={props.disabled || ids.length === 0} onChange={on => props.onToggle(ids, on)} />
    </div>
    {open ? <div className={css.kids}>
      {node.skill && children.length ? <SkillLeaf skill={node.skill} label={node.skill.name}
        disabled={props.disabled} t={t} onToggle={props.onToggle} showSource={props.surface === 'popover'} /> : null}
      {visibleChildren.map(child => <TreeNode key={child.path} {...props} node={child} />)}
    </div> : null}
  </>
}
