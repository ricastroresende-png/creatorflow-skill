/**
 * Dump.do - Normalizer
 *
 * Etapa 1: NORMALIZAR
 * Reduz ruído emocional e ambiguidade sem invalidar o conteúdo.
 */

import { NormalizedItem } from './types';

const ANXIETY_PATTERNS = [
  /precis[oa]\s+(muito\s+)?urgente/gi,
  /não\s+consigo/gi,
  /tá\s+tudo\s+uma\s+bagunça/gi,
  /muito\s+ansios[oa]/gi,
  /tô\s+perdid[oa]/gi,
  /mil\s+coisas/gi,
  /tudo\s+ao\s+mesmo\s+tempo/gi,
];

const VAGUE_PATTERNS = [
  /tipo\s+assim/gi,
  /sei\s+lá/gi,
  /talvez/gi,
  /acho\s+que/gi,
  /meio\s+que/gi,
];

export class Normalizer {
  normalize(rawText: string): NormalizedItem[] {
    // Split into individual items (by newlines, bullets, numbers)
    const items = this.splitIntoItems(rawText);

    return items.map(original => {
      let normalized = original;

      // Remove anxiety language
      ANXIETY_PATTERNS.forEach(pattern => {
        normalized = normalized.replace(pattern, '');
      });

      // Remove vague qualifiers
      VAGUE_PATTERNS.forEach(pattern => {
        normalized = normalized.replace(pattern, '');
      });

      // Clean up whitespace
      normalized = normalized.replace(/\s+/g, ' ').trim();

      // Extract intent
      const intent = this.extractIntent(normalized);

      return {
        original,
        normalized,
        intent,
      };
    }).filter(item => item.normalized.length > 0);
  }

  private splitIntoItems(text: string): string[] {
    // Split by common separators
    const lines = text
      .split(/[\n;]/)
      .map(line => line.trim())
      .filter(line => line.length > 0);

    const items: string[] = [];

    for (const line of lines) {
      // Remove bullet points, numbers, etc.
      const cleaned = line
        .replace(/^[-*•]\s+/, '')
        .replace(/^\d+[.)]\s+/, '')
        .trim();

      if (cleaned.length > 0) {
        items.push(cleaned);
      }
    }

    return items;
  }

  private extractIntent(text: string): string {
    // Try to identify the core intent
    const lowerText = text.toLowerCase();

    // Common intent patterns
    if (lowerText.match(/terminar|finalizar|concluir/)) {
      return 'completar';
    }
    if (lowerText.match(/começar|iniciar|criar/)) {
      return 'iniciar';
    }
    if (lowerText.match(/organizar|arrumar|limpar/)) {
      return 'organizar';
    }
    if (lowerText.match(/falar|ligar|contatar|email/)) {
      return 'comunicar';
    }
    if (lowerText.match(/decidir|definir|escolher/)) {
      return 'decidir';
    }
    if (lowerText.match(/estudar|aprender|pesquisar/)) {
      return 'aprender';
    }
    if (lowerText.match(/resolver|consertar|corrigir/)) {
      return 'resolver';
    }

    return 'agir';
  }
}
