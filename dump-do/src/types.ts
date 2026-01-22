/**
 * Dump.do - Core Type Definitions
 *
 * Type system for mental dump processing and decision making under cognitive load.
 */

export type EnergyLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export type ItemType = 'TAREFA' | 'PROJETO' | 'HÁBITO' | 'PESQUISA';

export interface DumpInput {
  text: string;
  energy?: EnergyLevel;
  timeframe?: string; // e.g., "hoje", "esta semana"
}

export interface NormalizedItem {
  original: string;
  normalized: string;
  intent: string;
}

export interface ClassifiedItem {
  content: string;
  type: ItemType;
  executable: boolean;
  dependencies: string[];
}

export interface PrioritizedAction {
  title: string;
  action: string;
  time_estimate: number;
  reason: string;
  type: 'quick_win' | 'structure' | 'delegate';
}

export interface DumpOutput {
  paths: {
    quick_win: PrioritizedAction;
    structure: PrioritizedAction;
    delegate: PrioritizedAction;
  };
  anti_goals: string[];
  summary: string;
}

export interface ProcessingContext {
  energy: EnergyLevel;
  timeframe: string;
  normalizedItems: NormalizedItem[];
  classifiedItems: ClassifiedItem[];
  executables: ClassifiedItem[];
  eliminated: ClassifiedItem[];
}
