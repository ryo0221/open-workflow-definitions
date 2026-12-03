export interface ImprovementHandoff {
  kind: 'improvement-handoff';
  format: 1;
  source: { artifact: string; version: number; hash: string };
  comparison: { id: string; basis: string };
  improvements: { id: string; title: string; state: 'adopted' | 'deferred' | 'rejected'; tasks?: string[] }[];
  flow?: { nodes?: string[]; edges?: { id: string; from: string; to: string; kind: 'sequence' | 'branch' | 'rework' | 'exception' }[] };
}
export interface CandidateMapping {
  rows: {
    improvement: string;
    add: Partial<Record<'phases' | 'deliverables' | 'acceptance' | 'roles' | 'items' | 'rules' | 'sections', Array<Record<string, unknown> & { id: string }>>>;
    flowNotes?: { edge: string; in: string; text: string }[];
  }[];
  deferred?: { improvement: string; reason: string }[];
}
export interface CandidateInput { base: unknown; handoff: ImprovementHandoff; mapping: CandidateMapping }
export interface CandidateProblem { code: string; message: string }
export interface ComposedCandidate {
  definition: Record<string, unknown> | null;
  trace: {
    rows: { improvement: string; added: Record<string, string[]>; flowNotes: { edge: string; in: string }[] }[];
    deferred: string[];
    flow: { edge: string; kind: string; as: 'note' }[];
  } | null;
  problems: CandidateProblem[];
}
export function composeCandidate(input: CandidateInput): ComposedCandidate;
export function candidateDigest(input: CandidateInput): Promise<string>;
export function checkApplication(
  input: CandidateInput,
  current: unknown,
  approval: { candidate: string; decision: 'approved' | 'rejected' } | null | undefined,
): Promise<{ ok: boolean; digest: string | null; definition: Record<string, unknown> | null; problems: CandidateProblem[] }>;
