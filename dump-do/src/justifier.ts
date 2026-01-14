/**
 * Dump.do - Justifier
 *
 * Etapa 5: JUSTIFICAR
 * Gera confiança e compreensão sem explicação excessiva.
 */

import { PrioritizedAction, EnergyLevel } from './types';

export class Justifier {
  justify(
    action: PrioritizedAction,
    energy: EnergyLevel,
    context: { totalItems: number; executables: number }
  ): string {
    const text = action.action.toLowerCase();

    switch (action.type) {
      case 'quick_win':
        return this.justifyQuickWin(text, context);

      case 'structure':
        return this.justifyStructure(text, context);

      case 'delegate':
        return this.justifyDelegate(text, energy);

      default:
        return 'Ação prioritária no momento';
    }
  }

  private justifyQuickWin(text: string, context: { totalItems: number }): string {
    if (text.match(/responder|enviar|ligar/)) {
      return 'Reduz pendência de comunicação e libera RAM mental';
    }

    if (text.match(/agendar|marcar/)) {
      return 'Transforma decisão em compromisso e reduz carga cognitiva';
    }

    if (text.match(/confirmar|verificar/)) {
      return 'Remove incerteza bloqueadora';
    }

    if (text.length < 40) {
      return 'Vitória rápida que gera momentum';
    }

    return 'Reduz carga mental imediata';
  }

  private justifyStructure(text: string, context: { totalItems: number; executables: number }): string {
    if (text.match(/decidir|definir|escolher/)) {
      return 'Destravar múltiplas ações dependentes';
    }

    if (text.match(/mapear|listar|documentar/)) {
      return 'Transforma caos em visibilidade e ação';
    }

    if (text.match(/criar|escrever|preparar/)) {
      return 'Estabelece fundação para execução seguinte';
    }

    if (context.executables < context.totalItems / 2) {
      return 'Converte intenção vaga em próximos passos claros';
    }

    return 'Destrava o gargalo principal';
  }

  private justifyDelegate(text: string, energy: EnergyLevel): string {
    if (text.match(/automatizar/)) {
      return 'Reduz trabalho recorrente futuro';
    }

    if (text.match(/delegar|pedir/)) {
      return 'Distribui carga e protege seu foco';
    }

    if (text.match(/agendar|postergar/)) {
      if (energy === 'LOW') {
        return 'Protege energia atual para o essencial';
      }
      return 'Remove do radar imediato sem perder controle';
    }

    if (text.match(/eliminar|cancelar|recusar/)) {
      return 'Protege recursos para prioridades reais';
    }

    return 'Gerencia carga sem executar agora';
  }

  generateSummary(
    selected: PrioritizedAction[],
    totalItems: number,
    energy: EnergyLevel
  ): string {
    const verbs = {
      quick_win: this.extractMainVerb(selected[0]?.action || ''),
      structure: this.extractMainVerb(selected[1]?.action || ''),
      delegate: this.extractMainVerb(selected[2]?.action || ''),
    };

    if (energy === 'LOW') {
      return `Foco em vitória rápida e proteção de energia: ${verbs.quick_win}, depois estruturar o essencial.`;
    }

    if (totalItems > 10) {
      return `De ${totalItems} itens para 3 ações: resolver comunicação, destravar gargalo, gerenciar o resto.`;
    }

    return `Caminho claro: ${verbs.quick_win} para alívio, ${verbs.structure} para avanço, ${verbs.delegate} para controle.`;
  }

  private extractMainVerb(action: string): string {
    const words = action.toLowerCase().split(' ');
    const verbs = ['enviar', 'ligar', 'escrever', 'criar', 'definir', 'decidir', 'agendar', 'responder', 'mapear'];

    for (const word of words) {
      if (verbs.includes(word)) {
        return word;
      }
    }

    return words[0] || 'agir';
  }
}
