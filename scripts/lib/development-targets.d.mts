export interface DevelopmentTarget {
  service: string;
  projectId: string | null;
  branchId: string | null;
  endpointId: string;
  endpointType: 'direct' | 'pooler';
  database: string;
  schema: string;
  connectionString: string;
}

export const DEVELOPMENT_SERVICES: readonly string[];
export function assertDevelopmentTargetUrl(service: string, connectionString: string, options?: { projectRoot?: string }): DevelopmentTarget;
export function resolveDevelopmentTarget(optionsService: string, options?: { env?: Record<string, string | undefined>; projectRoot?: string; includeGenericOverrides?: boolean; includeServiceOverride?: boolean }): DevelopmentTarget;
export function resolveDevelopmentTargets(options?: { env?: Record<string, string | undefined>; projectRoot?: string }): DevelopmentTarget[];
export function resolveAndVerifyDevelopmentTargets(services: string[], options?: { env?: Record<string, string | undefined>; projectRoot?: string }): Promise<DevelopmentTarget[]>;
export function targetEnvironment(target: DevelopmentTarget, env?: Record<string, string | undefined>): Record<string, string | undefined>;
export function verifyDevelopmentTarget(target: DevelopmentTarget, options?: { ClientClass?: any }): Promise<void>;
export function verifyDevelopmentTargets(targets: DevelopmentTarget[]): Promise<void>;
