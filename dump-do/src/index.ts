/**
 * Dump.do - Main Orchestrator
 *
 * Transforma dump mental em decisão mínima e segura.
 */

import { DumpInput, DumpOutput, EnergyLevel, ProcessingContext, PrioritizedAction, ClassifiedItem } from './types';
import { Normalizer } from './normalizer';
import { Classifier } from './classifier';
import { Prioritizer } from './prioritizer';
import { Eliminator } from './eliminator';
import { Justifier } from './justifier';
import { Formatter } from './formatter';

export class DumpDo {
  private normalizer: Normalizer;
  private classifier: Classifier;
  private prioritizer: Prioritizer;
  private eliminator: Eliminator;
  private justifier: Justifier;
  private formatter: Formatter;

  constructor() {
    this.normalizer = new Normalizer();
    this.classifier = new Classifier();
    this.prioritizer = new Prioritizer();
    this.eliminator = new Eliminator();
    this.justifier = new Justifier();
    this.formatter = new Formatter();
  }

  /**
   * Processa um dump mental e retorna decisão estruturada.
   */
  process(input: DumpInput): DumpOutput {
    const energy = input.energy || 'MEDIUM';
    const timeframe = input.timeframe || 'hoje';

    // Etapa 1: NORMALIZAR
    const normalizedItems = this.normalizer.normalize(input.text);

    if (normalizedItems.length === 0) {
      return this.emptyOutput(energy);
    }

    // Etapa 2: CLASSIFICAR
    const classifiedItems = this.classifier.classify(normalizedItems);

    // Etapa 3: PRIORIZAR (RUTHLESS)
    const { selected, eliminated } = this.prioritizer.prioritize(classifiedItems, energy);

    if (selected.length === 0) {
      return this.noExecutablesOutput(classifiedItems, energy);
    }

    // Ensure we have exactly 3 actions
    const actions = this.ensureThreeActions(selected, classifiedItems, energy);

    // Etapa 4: ELIMINAR
    const antiGoals = this.eliminator.generateAntiGoals(classifiedItems, eliminated);

    // Etapa 5: JUSTIFICAR
    const context = {
      totalItems: classifiedItems.length,
      executables: classifiedItems.filter(item => item.executable).length,
    };

    actions.forEach(action => {
      action.reason = this.justifier.justify(action, energy, context);
    });

    const summary = this.justifier.generateSummary(actions, classifiedItems.length, energy);

    // Montar output final
    return {
      paths: {
        quick_win: actions.find(a => a.type === 'quick_win') || actions[0],
        structure: actions.find(a => a.type === 'structure') || actions[1],
        delegate: actions.find(a => a.type === 'delegate') || actions[2],
      },
      anti_goals: antiGoals,
      summary,
    };
  }

  /**
   * Processa e formata em formato humano.
   */
  processAndFormat(input: DumpInput, format: 'json' | 'human' | 'compact' = 'human'): string {
    const output = this.process(input);

    switch (format) {
      case 'json':
        return this.formatter.format(output);
      case 'compact':
        return this.formatter.formatCompact(output);
      case 'human':
      default:
        return this.formatter.formatHuman(output);
    }
  }

  private ensureThreeActions(
    actions: PrioritizedAction[],
    allItems: ClassifiedItem[],
    energy: EnergyLevel
  ): PrioritizedAction[] {
    if (actions.length >= 3) {
      return actions.slice(0, 3);
    }

    // If we have less than 3, try to fill with executables
    const executables = allItems.filter(item => item.executable);
    const actionContents = new Set(actions.map(a => a.action));

    while (actions.length < 3 && executables.length > 0) {
      const next = executables.find(item => !actionContents.has(item.content));
      if (!next) break;

      const type = actions.length === 0 ? 'quick_win' :
                   actions.length === 1 ? 'structure' : 'delegate';

      actions.push({
        title: next.content.slice(0, 50),
        action: next.content,
        time_estimate: 15,
        reason: '',
        type,
      });

      actionContents.add(next.content);
    }

    // If still not 3, create meta-actions
    while (actions.length < 3) {
      const type = actions.length === 0 ? 'quick_win' :
                   actions.length === 1 ? 'structure' : 'delegate';

      actions.push(this.createMetaAction(allItems, type));
    }

    return actions;
  }

  private createMetaAction(items: ClassifiedItem[], type: string): PrioritizedAction {
    if (type === 'quick_win') {
      return {
        title: 'Listar próximos passos',
        action: 'Escolher UMA ação executável agora de cada item vago',
        time_estimate: 10,
        reason: 'Converte intenção em ação concreta',
        type: 'quick_win',
      };
    }

    if (type === 'structure') {
      return {
        title: 'Mapear dependências',
        action: 'Identificar o que está bloqueando cada item',
        time_estimate: 15,
        reason: 'Transforma bloqueio em próximo passo',
        type: 'structure',
      };
    }

    return {
      title: 'Reduzir escopo',
      action: 'Eliminar itens que não são prioridade esta semana',
      time_estimate: 10,
      reason: 'Protege foco e energia',
      type: 'delegate',
    };
  }

  private emptyOutput(energy: EnergyLevel): DumpOutput {
    return {
      paths: {
        quick_win: {
          title: 'Fazer um dump mental',
          action: 'Escrever tudo que está na cabeça sem filtro',
          time_estimate: 10,
          reason: 'Externaliza carga cognitiva',
          type: 'quick_win',
        },
        structure: {
          title: 'Definir prioridade atual',
          action: 'Escolher UMA coisa mais importante agora',
          time_estimate: 5,
          reason: 'Clareza direciona ação',
          type: 'structure',
        },
        delegate: {
          title: 'Pausar novas entradas',
          action: 'Fechar notificações e mensagens por 1h',
          time_estimate: 1,
          reason: 'Protege foco mínimo',
          type: 'delegate',
        },
      },
      anti_goals: [
        'Tentar planejar sem ter clareza',
        'Abrir mais tarefas sem fechar as atuais',
      ],
      summary: 'Nada para processar: comece externalizando o que está na mente.',
    };
  }

  private noExecutablesOutput(items: ClassifiedItem[], energy: EnergyLevel): DumpOutput {
    return {
      paths: {
        quick_win: {
          title: 'Concretizar uma ação',
          action: 'Escolher UMA intenção e escrever o primeiro passo executável',
          time_estimate: 5,
          reason: 'Transforma vago em concreto',
          type: 'quick_win',
        },
        structure: {
          title: 'Mapear bloqueios',
          action: 'Listar o que impede cada item de ser feito agora',
          time_estimate: 10,
          reason: 'Identifica dependências reais',
          type: 'structure',
        },
        delegate: {
          title: 'Eliminar itens irreais',
          action: 'Riscar tudo que não tem próximo passo claro',
          time_estimate: 5,
          reason: 'Remove carga mental sem ação',
          type: 'delegate',
        },
      },
      anti_goals: [
        'Trabalhar em itens vagos sem primeiro concretizá-los',
        'Adicionar mais tarefas abstratas',
        'Planejar sem executar',
      ],
      summary: 'Nada executável detectado: desça um nível causal para destravar.',
    };
  }
}

// Export types and classes
export * from './types';
export { Normalizer } from './normalizer';
export { Classifier } from './classifier';
export { Prioritizer } from './prioritizer';
export { Eliminator } from './eliminator';
export { Justifier } from './justifier';
export { Formatter } from './formatter';
