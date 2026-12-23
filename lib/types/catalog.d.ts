import { type PropagationMetadata } from './propagation.ts';
export declare function isHostSkillName(name: string): boolean;
export type UserHomeKind = 'agent' | 'dsh';
export type ProjectHomeKind = 'project-dsh' | 'project-agents';
export type HomeKind = UserHomeKind | ProjectHomeKind;
export type Gate = 'on' | 'off';
export type VisibilityLayer = 'global' | 'project' | 'session';
export type LayerGate = Gate | 'inherit';
export type GroupGate = 'on' | 'off' | 'mixed';
export type AbsolutePath = string;
export type SkillId = string & {
    readonly __brand: 'SkillId';
};
export type PackId = string & {
    readonly __brand: 'PackId';
};
export type VisibilityDocument = PropagationMetadata & {
    readonly version: 2;
    readonly default: LayerGate;
    readonly gates: Readonly<Record<string, LayerGate>>;
    readonly legacySnapshot?: boolean;
};
export declare const VisibilityDocument: {
    readonly empty: () => VisibilityDocument;
    readonly global: (defaultGate?: Gate) => VisibilityDocument;
    readonly off: (ids: readonly SkillId[]) => VisibilityDocument;
    readonly on: (ids: readonly SkillId[]) => VisibilityDocument;
};
/**
 * Stable project scope key. Project-local gates are stored in the user's
 * SkillHub store, keyed by this hash so two workspaces never share a gate even
 * when their skill directories use the same relative skill name.
 */
export declare function projectScopeKey(projectRoot: string): string;
export declare function skillId(home: HomeKind, relPath: string, projectRoot?: string): SkillId;
/**
 * Resolve the project root exactly like the official filesystem skill
 * provider: the nearest ancestor containing `.git`, falling back to the
 * starting directory when no repository marker exists.
 */
export declare function findProjectRoot(start: string): string;
export declare function packId(home: HomeKind, name: string): PackId;
export declare function parseSkillId(id: SkillId): {
    home: HomeKind;
    relPath: string;
};
export type BrokenReason = {
    readonly kind: 'missing-symlink-target';
    readonly target: string;
} | {
    readonly kind: 'unreadable-skill';
    readonly message: string;
} | {
    readonly kind: 'invalid-frontmatter';
    readonly message: string;
} | {
    readonly kind: 'invalid-name';
    readonly raw: string;
} | {
    readonly kind: 'symlink-cycle';
    readonly target: string;
} | {
    readonly kind: 'empty-pack';
};
export interface BrokenEntry {
    readonly home: HomeKind;
    readonly path: AbsolutePath;
    readonly reason: BrokenReason;
}
export interface OfferedSkill {
    readonly id: SkillId;
    readonly name: string;
    readonly description: string;
    readonly whenToUse?: string;
    readonly home: HomeKind;
    readonly path: AbsolutePath;
    readonly directory: AbsolutePath;
    readonly invocation: {
        readonly modelInvocable: boolean;
        readonly userInvocable: boolean;
    };
    readonly content: string;
}
export interface ManagedSkill extends OfferedSkill {
    readonly gate: Gate;
    readonly source: VisibilityLayer;
}
export interface Collision {
    readonly name: string;
    readonly skills: readonly SkillId[];
}
export interface SkillNode {
    readonly kind: 'skill';
    readonly id: SkillId;
    readonly name: string;
    readonly description: string;
    readonly home: HomeKind;
    readonly path: AbsolutePath;
    readonly gate: Gate;
    readonly source: VisibilityLayer;
    readonly collision: boolean;
}
export interface BrokenNode {
    readonly kind: 'broken';
    readonly home: HomeKind;
    readonly name: string;
    readonly path: AbsolutePath;
    readonly reason: BrokenReason;
}
export interface GroupNode {
    readonly kind: 'group';
    readonly home: HomeKind;
    readonly name: string;
    readonly rel: string;
    readonly path: AbsolutePath;
    readonly gate: GroupGate;
    readonly skill: SkillNode | null;
    readonly children: readonly FolderChild[];
}
export type FolderChild = GroupNode | BrokenNode;
export interface PackNode {
    readonly kind: 'pack';
    readonly id: PackId;
    readonly home: HomeKind;
    readonly name: string;
    readonly path: AbsolutePath;
    readonly link: {
        kind: 'symlink';
        target: string;
    } | {
        kind: 'directory';
    } | {
        kind: 'broken-symlink';
        target: string;
    };
    readonly gate: GroupGate;
    readonly skill: SkillNode | null;
    readonly children: readonly FolderChild[];
}
export interface RootSkillNode {
    readonly kind: 'root-skill';
    readonly id: SkillId;
    readonly name: string;
    readonly description: string;
    readonly home: HomeKind;
    readonly path: AbsolutePath;
    readonly gate: Gate;
    readonly source: VisibilityLayer;
    readonly collision: boolean;
}
export type CatalogNode = PackNode | RootSkillNode | BrokenNode;
export interface HomeRoot {
    readonly kind: 'home';
    readonly home: HomeKind;
    readonly path: AbsolutePath;
    readonly children: readonly CatalogNode[];
}
export interface Catalog {
    readonly offered: readonly OfferedSkill[];
    readonly inventory: readonly ManagedSkill[];
    readonly tree: readonly HomeRoot[];
    readonly collisions: readonly Collision[];
    readonly broken: readonly BrokenEntry[];
    readonly layer?: VisibilityLayer;
    /**
     * True when gates were resolved through the whole inheritance chain (Global,
     * then Project, then Chat). `layer` still names the layer whose document the
     * user is editing while each entry's `source` names the layer that actually
     * decided its gate, so an inherited override stays attributable.
     */
    readonly resolved?: boolean;
    readonly legacySessionSnapshot?: boolean;
    /** Whether workspace roots were requested by configuration. */
    readonly workspaceSkills?: boolean;
    /** Project root used for workspace-local discovery, when available. */
    readonly workspaceRoot?: AbsolutePath;
    /** Temporary UI option: show the project-skill label next to local skills. */
    readonly showProjectSkillTag?: boolean;
    /** Temporary UI option: custom text for the project-skill label. */
    readonly projectSkillTagText?: string;
}
export interface ResolveInput {
    readonly agentHome: AbsolutePath;
    readonly dshHome: AbsolutePath;
    /** When set, also scan this project's `.dsh/skills` and `.agents/skills`. */
    readonly projectRoot?: AbsolutePath;
    readonly global?: VisibilityDocument;
    readonly project?: VisibilityDocument;
    readonly session?: VisibilityDocument;
    /**
     * Fold Project and Chat into the Global document first, so every leaf reports
     * the gate the runtime would enforce no matter which layer the reader is
     * editing. Without it the layers stay separate and `gateStateOf` already
     * lets a deeper layer win on top of the global default.
     */
    readonly composeChain?: boolean;
}
export declare function resolveCatalog(input: ResolveInput): Catalog;
export declare function findGroupByRel(node: PackNode | GroupNode, rel: string): PackNode | GroupNode | undefined;
export declare function descendantSkillIds(node: PackNode | GroupNode): SkillId[];
export declare function collectSkillGates(tree: readonly HomeRoot[]): {
    id: SkillId;
    gate: Gate;
}[];
//# sourceMappingURL=catalog.d.ts.map