export type Confidence = 'academic' | 'community' | 'anecdotal' | 'family';

export interface Variant { form: string; note?: string }
export interface Example { dialect: string; english: string; dutch?: string }

export interface AudioClip {
  /** URL (in /public/audio) or `idb:<key>` for in-app family recordings */
  src: string;
  speaker?: string;
  /** e.g. "Waregem, born 1958" */
  origin?: string;
  verified?: boolean;
}

export interface LexEntry {
  id: string;
  dialect: string;
  english: string;
  dutch: string;
  respelling: string;
  category: string;
  pos: string;
  literal?: string;
  notes: string;
  variants: Variant[];
  example: Example | null;
  compare?: { westFlemish?: string; sources?: string[] };
  sources: string[];
  confidence: Confidence;
  nativeVerified: boolean;
  verifiedBy?: string;
  audio: AudioClip[];
  focus: string[];
  asrHints: string[];
  /** true for entries created in the Family Lab */
  family?: boolean;
}

export interface Feature { label: string; tip: string; sources: string[] }

export interface Lexicon {
  version: number;
  dialectId: string;
  features: Record<string, Feature>;
  entries: LexEntry[];
}

export interface Source { id: string; title: string; url: string; tier: Confidence; note: string }

export type NodeKind = 'lesson' | 'speaking' | 'review' | 'checkpoint' | 'scenario' | 'awaiting';

export interface PathNode {
  id: string;
  kind: NodeKind;
  title: string;
  entries?: string[];
  grammar?: string;
  scenario?: string;
  need?: string;
}

export interface Unit { id: string; title: string; subtitle: string; intro?: string; nodes: PathNode[] }
export interface Level { id: string; title: string; color: string; units: Unit[] }

export interface ScenarioOption { entry?: string; text?: string; english?: string; correct: boolean; feedback: string }
export type ScenarioStep =
  | { type: 'line'; speaker: string; entry: string }
  | { type: 'narration'; text: string }
  | { type: 'choice'; prompt: string; mode?: 'say' | 'meaning'; options: ScenarioOption[] };

export interface Scenario { title: string; setting: string; note: string; steps: ScenarioStep[] }

export interface Curriculum { dialectId: string; levels: Level[]; scenarios: Record<string, Scenario> }

export interface Content {
  lexicon: Lexicon;
  byId: Record<string, LexEntry>;
  curriculum: Curriculum;
  sources: Record<string, Source>;
  /** flattened ordered path */
  nodes: Array<PathNode & { levelId: string; unitId: string; index: number }>;
}
