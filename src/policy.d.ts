export type Requirement =
  | { type: 'raise-kind'; condition: string; to: 'approval' }
  | { type: 'count'; condition: string; count: number }
  | { type: 'add-condition'; id: string; phase: string; target: string; kind: 'confirmation' | 'approval'; approvers: { roles: string[]; count?: number }; text?: string }
  | { type: 'enable-separation'; separation: string }
  | { type: 'add-separation'; separation: { id: string; type: 'distinct-persons' | 'not-performer'; conditions: string[]; text?: string } }
  | { type: 'operation'; operation: string; phase?: string; approvers: { roles: string[]; count?: number } };
export interface PolicyLayer {
  id: string;
  version?: string;
  mandatory?: Requirement[];
  defaults?: { name: string; requirement: Requirement }[];
  delegable?: string[];
  overrides?: { name: string; with: Requirement | null }[];
}
export interface EffectivePolicy {
  acceptance: Array<Record<string, unknown> & { id: string; kind?: string; approvers?: { roles: string[]; count: number }; origin: string[] }>;
  phases: { id: string; acceptance: string[] }[];
  separations: Array<{ id: string; type: string; conditions: string[]; applies: string; text?: string; active: boolean; origin: string[] }>;
  operations: { operation: string; phase?: string; approvers: { roles: string[]; count: number }; origin: string[] }[];
  problems: string[];
}
export function resolvePolicy(definition: unknown, layers?: PolicyLayer[]): EffectivePolicy;
/** 定義を見ずに層だけを確かめる（format 1 の定義を使う Project でも使える）。問題の文の並びを返す。 */
export function checkPolicyLayers(layers: unknown): string[];
export function canonicalJson(value: unknown): string;
export function digest(value: unknown): Promise<string>;
