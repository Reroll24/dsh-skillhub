import { type Context, type Volatile } from '@deepseek-ai/cordis';
import z from '@deepseek-ai/schemastery';
import { SkillHub } from './hub.ts';
export declare const name = "dsh-skillhub";
export declare const inject: string[];
export interface Config {
    /** Profile field. A settings edit is stored immediately and read on the next Host load. */
    enabled: Volatile<boolean>;
    /**
     * Opt in to discovering workspace-local skills under the current project
     * root's `.dsh/skills` and `.agents/skills` directories. Off by default:
     * ADR 0001 scopes SkillHub to installed user homes unless this is enabled.
     */
    includeWorkspaceSkills: Volatile<boolean>;
    /**
     * Temporary debugging option: show the project-skill label next to
     * workspace-local skills. Defaults to true to preserve the current UI.
     */
    showProjectSkillTag: Volatile<boolean>;
    /**
     * Temporary debugging option: text shown inside the project-skill label.
     * Empty falls back to the current UI locale's default label.
     */
    projectSkillTagText: Volatile<string>;
}
export declare const Config: z<Schemastery.ObjectS<NoInfer<{
    enabled: z<boolean, boolean, "volatile-defined">;
    includeWorkspaceSkills: z<boolean, boolean, "volatile-defined">;
    showProjectSkillTag: z<boolean, boolean, "volatile-defined">;
    projectSkillTagText: z<string, string, "volatile-defined">;
}>>, Schemastery.ObjectT<NoInfer<{
    enabled: z<boolean, boolean, "volatile-defined">;
    includeWorkspaceSkills: z<boolean, boolean, "volatile-defined">;
    showProjectSkillTag: z<boolean, boolean, "volatile-defined">;
    projectSkillTagText: z<string, string, "volatile-defined">;
}>>, "plain">;
export declare function apply(ctx: Context, config: Config): void;
export declare function attachAgentProvider(owner: Context, hub: SkillHub, payload: unknown): void;
//# sourceMappingURL=dsh-skillhub.d.ts.map