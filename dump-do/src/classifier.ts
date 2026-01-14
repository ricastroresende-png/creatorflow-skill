/**
 * Dump.do - Classifier
 *
 * Etapa 2: CLASSIFICAR
 * Separa pensamento em tipos cognitivos distintos.
 */

import { NormalizedItem, ClassifiedItem, ItemType } from './types';

const VAGUE_VERBS = ['trabalhar', 'organizar', 'pensar', 'resolver', 'melhorar', 'estudar'];

export class Classifier {
  classify(items: NormalizedItem[]): ClassifiedItem[] {
    return items.map(item => {
      const type = this.determineType(item);
      const executable = this.isExecutable(item);
      const dependencies = this.extractDependencies(item);

      return {
        content: item.normalized,
        type,
        executable,
        dependencies,
      };
    });
  }

  private determineType(item: NormalizedItem): ItemType {
    const text = item.normalized.toLowerCase();

    // Check for research indicators
    if (text.match(/pesquisar|buscar|procurar|investigar|estudar|aprender|ler sobre/)) {
      return 'PESQUISA';
    }

    // Check for habit indicators
    if (text.match(/todo\s+dia|toda\s+semana|sempre|manter|continuar|rotina/)) {
      return 'HÁBITO';
    }

    // Check for project indicators (multi-step)
    if (text.match(/projeto|implementar|desenvolver|planejar|criar\s+sistema|montar|construir/)) {
      // If it's vague or complex, it's a project
      if (this.hasVagueVerb(text) || text.length > 100) {
        return 'PROJETO';
      }
    }

    // Check if it has clear next step
    if (this.hasConcreteAction(text)) {
      return 'TAREFA';
    }

    // Default to project if unclear
    return 'PROJETO';
  }

  private isExecutable(item: NormalizedItem): boolean {
    const text = item.normalized.toLowerCase();

    // Not executable if vague
    if (this.hasVagueVerb(text)) {
      return false;
    }

    // Not executable if too abstract
    if (text.match(/conceito|ideia|estratégia|filosofia|abordagem/) && !text.match(/escrever|documentar|definir/)) {
      return false;
    }

    // Not executable if research without clear scope
    if (text.match(/pesquisar|estudar/) && !text.match(/sobre|por|até|documento|artigo/)) {
      return false;
    }

    // Executable if has concrete verb + object
    return this.hasConcreteAction(text);
  }

  private hasVagueVerb(text: string): boolean {
    return VAGUE_VERBS.some(verb => {
      const regex = new RegExp(`\\b${verb}\\b`, 'i');
      return regex.test(text);
    });
  }

  private hasConcreteAction(text: string): boolean {
    // Check for concrete action verbs
    const concreteVerbs = [
      'enviar', 'ligar', 'escrever', 'abrir', 'fechar', 'agendar',
      'responder', 'revisar', 'atualizar', 'deletar', 'salvar',
      'baixar', 'instalar', 'configurar', 'testar', 'verificar',
      'pagar', 'comprar', 'pedir', 'solicitar', 'confirmar',
      'arquivar', 'documentar', 'anotar', 'marcar', 'registrar',
    ];

    return concreteVerbs.some(verb => {
      const regex = new RegExp(`\\b${verb}\\b`, 'i');
      return regex.test(text);
    });
  }

  private extractDependencies(item: NormalizedItem): string[] {
    const text = item.normalized.toLowerCase();
    const dependencies: string[] = [];

    // Check for explicit dependencies
    if (text.match(/depois|após|quando|se|caso|precisa|depende|requer/)) {
      dependencies.push('condição não verificada');
    }

    if (text.match(/aguardando|esperando|pendente/)) {
      dependencies.push('aguardando terceiros');
    }

    if (text.match(/acesso|senha|credencial|permissão/)) {
      dependencies.push('acesso/credenciais');
    }

    if (text.match(/aprovação|autorização|ok|confirma/)) {
      dependencies.push('aprovação pendente');
    }

    return dependencies;
  }
}
