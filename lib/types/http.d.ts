import type { installMcpVisibility } from './mcp-runtime.ts';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { SkillHub } from './hub.ts';
export type SkillHubConfigPatch = {
    includeWorkspaceSkills?: boolean;
    showProjectSkillTag?: boolean;
    projectSkillTagText?: string;
};
export declare function handleSkillHubHttp(hub: SkillHub, invalidate: () => void, requestRejection?: (req: IncomingMessage) => 401 | 403 | 503 | undefined, mcp?: ReturnType<typeof installMcpVisibility>, updateConfig?: (patch: SkillHubConfigPatch) => Promise<void>): (req: IncomingMessage, res: ServerResponse) => Promise<void>;
//# sourceMappingURL=http.d.ts.map