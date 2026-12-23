import { type Catalog, type HomeKind, type SkillId, type UserHomeKind, type VisibilityLayer } from './catalog.ts';
export type LayerName = VisibilityLayer;
export type CatalogQuery = {
    readonly sessionId?: string;
    readonly folder?: string;
    readonly layer?: LayerName;
    readonly resolved?: boolean;
};
export interface HubPaths {
    readonly agentHome: string;
    readonly dshHome: string;
    readonly storeDir: string;
    /** Opt in to workspace-local discovery under the current project root. */
    readonly includeWorkspaceSkills?: boolean | (() => boolean);
    /** Temporary UI option: show the project-skill label next to local skills. */
    readonly showProjectSkillTag?: boolean | (() => boolean);
    /** Temporary UI option: custom text for the project-skill label. */
    readonly projectSkillTagText?: string | (() => string);
}
export type VisibilityTarget = {
    readonly kind: 'skill';
    readonly id: SkillId;
} | {
    readonly kind: 'group';
    readonly packHome: HomeKind;
    readonly packName: string;
    readonly rel: string;
} | {
    readonly kind: 'home';
    readonly home: HomeKind;
} | {
    readonly kind: 'ids';
    readonly ids: readonly SkillId[];
} | {
    readonly kind: 'all';
};
export type ToggleTarget = VisibilityTarget & {
    readonly on: boolean;
};
export declare class SkillHub {
    readonly paths: HubPaths;
    private readonly workspaceSkillsSource;
    private readonly projectTagVisibleSource;
    private readonly projectTagTextSource;
    constructor(paths: HubPaths);
    /** Current opt-in value; a function source lets the Host refresh it live. */
    get includeWorkspaceSkills(): boolean;
    /** Current project-skill label visibility, read live from configuration. */
    get showProjectSkillTag(): boolean;
    /** Current custom project-skill label text; empty means the locale default. */
    get projectSkillTagText(): string;
    private globalPath;
    private projectPath;
    private sessionPath;
    private documentPath;
    /** UI and provider use the same scoped, latest-operation resolution. */
    catalog(query?: CatalogQuery): Catalog;
    layerCatalog(layer: LayerName, folder?: string, sessionId?: string): Catalog;
    displayedCatalog(layer: LayerName, folder?: string, sessionId?: string): Catalog;
    toggle(query: {
        layer: LayerName;
        sessionId?: string;
        folder?: string;
        target: ToggleTarget;
    }): Catalog;
    /** Compatibility for older clients only; no restore controls in the current UI. */
    inherit(query: {
        layer: LayerName;
        sessionId?: string;
        folder?: string;
        target: VisibilityTarget;
    }): Catalog;
    resetSession(sessionId: string, folder?: string): Catalog;
    resetProject(folder: string): Catalog;
    install(sourceDir: string, home: UserHomeKind): Catalog;
}
//# sourceMappingURL=hub.d.ts.map