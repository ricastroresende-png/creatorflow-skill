/**
 * Dump.do - Prioritizer
 *
 * Etapa 3: PRIORIZAR (RUTHLESS)
 * Escolhe o mínimo que gera alívio e avanço real.
 */

import { ClassifiedItem, PrioritizedAction, EnergyLevel } from './types';

interface ScoredAction {
  item: ClassifiedItem;
  score: number;
  category: 'quick_win' | 'structure' | 'delegate';
}

export class Prioritizer {
  prioritize(
    items: ClassifiedItem[],
    energy: EnergyLevel
  ): { selected: PrioritizedAction[]; eliminated: ClassifiedItem[] } {
    // Only consider executable items
    const executables = items.filter(item => item.executable);

    if (executables.length === 0) {
      // If nothing is executable, we need to break down items
      return {
        selected: [],
        eliminated: items,
      };
    }

    // Score all executables
    const scored = executables.map(item => this.scoreItem(item, energy));

    // Select exactly 3 actions
    const { actions, selectedContents } = this.selectThree(scored, energy);

    // Everything else is eliminated
    const eliminated = items.filter(item => !selectedContents.has(item.content));

    return { selected: actions, eliminated };
  }

  private scoreItem(item: ClassifiedItem, energy: EnergyLevel): ScoredAction {
    let score = 0;
    let category: 'quick_win' | 'structure' | 'delegate' = 'structure';

    const text = item.content.toLowerCase();

    // Quick win indicators (reduces mental load fast)
    if (text.length < 50) score += 3;
    if (text.match(/enviar|ligar|responder|confirmar|agendar/)) {
      score += 5;
      category = 'quick_win';
    }
    if (text.match(/rápido|simples|só|apenas/)) {
      score += 2;
      category = 'quick_win';
    }

    // Structure indicators (unblocks main bottleneck)
    if (text.match(/decidir|definir|escolher|planejar/)) {
      score += 4;
      category = 'structure';
    }
    if (text.match(/criar|escrever|documentar|mapear/)) {
      score += 3;
      category = 'structure';
    }
    if (item.dependencies.length === 0) {
      score += 2; // No blockers
    }

    // Delegate indicators
    if (text.match(/automatizar|delegar|pedir|solicitar/)) {
      score += 4;
      category = 'delegate';
    }
    if (text.match(/agendar|postergar|depois/)) {
      score += 2;
      category = 'delegate';
    }

    // Adjust for energy level
    if (energy === 'LOW') {
      if (category === 'quick_win') score += 3;
      if (text.length > 50) score -= 2;
      if (text.match(/pensar|analisar|revisar/)) score -= 3;
    } else if (energy === 'HIGH') {
      if (category === 'structure') score += 2;
    }

    // Reduce score if has dependencies
    score -= item.dependencies.length * 2;

    return { item, score, category };
  }

  private selectThree(
    scored: ScoredAction[],
    energy: EnergyLevel
  ): { actions: PrioritizedAction[]; selectedContents: Set<string> } {
    // Separate by category
    const quickWins = scored.filter(s => s.category === 'quick_win');
    const structures = scored.filter(s => s.category === 'structure');
    const delegates = scored.filter(s => s.category === 'delegate');

    // Sort each category by score
    quickWins.sort((a, b) => b.score - a.score);
    structures.sort((a, b) => b.score - a.score);
    delegates.sort((a, b) => b.score - a.score);

    const selected: PrioritizedAction[] = [];
    const selectedContents = new Set<string>();

    // Select best from each category
    const quickWin = quickWins[0] || structures[0] || scored[0];
    if (quickWin) {
      selected.push(this.createAction(quickWin.item, 'quick_win', energy));
      selectedContents.add(quickWin.item.content);
    }

    // For structure, pick the highest scoring structural item
    const structure = structures.find(s => s.item !== quickWin?.item) || scored.find(s => s.item !== quickWin?.item);
    if (structure) {
      selected.push(this.createAction(structure.item, 'structure', energy));
      selectedContents.add(structure.item.content);
    }

    // For delegate, prefer actual delegation/automation
    const delegate = delegates.find(s => s.item !== quickWin?.item && s.item !== structure?.item) ||
                      scored.find(s => s.item !== quickWin?.item && s.item !== structure?.item);
    if (delegate) {
      selected.push(this.createAction(delegate.item, 'delegate', energy));
      selectedContents.add(delegate.item.content);
    }

    return { actions: selected, selectedContents };
  }

  private createAction(
    item: ClassifiedItem,
    type: 'quick_win' | 'structure' | 'delegate',
    energy: EnergyLevel
  ): PrioritizedAction {
    const title = this.extractTitle(item.content);
    const action = this.concretizeAction(item.content);
    const time_estimate = this.estimateTime(item.content, energy);

    return {
      title,
      action,
      time_estimate,
      reason: '', // Will be filled by Justifier
      type,
    };
  }

  private extractTitle(text: string): string {
    // Extract verb + object (max 50 chars)
    const words = text.split(' ');
    let title = words.slice(0, 6).join(' ');

    if (title.length > 50) {
      title = title.substring(0, 47) + '...';
    }

    return title;
  }

  private concretizeAction(text: string): string {
    // Try to extract the most concrete first step
    const verbs = ['abrir', 'enviar', 'ligar', 'escrever', 'agendar', 'criar'];

    for (const verb of verbs) {
      if (text.toLowerCase().includes(verb)) {
        // Found a concrete verb, use it
        return text;
      }
    }

    // Otherwise, prepend "Iniciar:"
    return text;
  }

  private estimateTime(text: string, energy: EnergyLevel): number {
    const length = text.length;
    let baseTime = 15;

    if (length < 30) baseTime = 5;
    else if (length < 50) baseTime = 10;
    else if (length < 80) baseTime = 15;
    else baseTime = 30;

    // Adjust for energy
    if (energy === 'LOW') {
      baseTime = Math.min(baseTime, 15);
    }

    return baseTime;
  }
}
