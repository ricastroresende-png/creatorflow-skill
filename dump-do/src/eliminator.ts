/**
 * Dump.do - Eliminator
 *
 * Etapa 4: ELIMINAR
 * Protege o foco do usuário identificando o que NÃO deve ser feito agora.
 */

import { ClassifiedItem } from './types';

export class Eliminator {
  generateAntiGoals(
    allItems: ClassifiedItem[],
    eliminatedItems: ClassifiedItem[]
  ): string[] {
    const antiGoals: string[] = [];

    // Identify patterns in eliminated items
    const research = eliminatedItems.filter(item => item.type === 'PESQUISA');
    const projects = eliminatedItems.filter(item => item.type === 'PROJETO');
    const vague = eliminatedItems.filter(item => !item.executable);
    const dependent = eliminatedItems.filter(item => item.dependencies.length > 0);

    // Generate specific anti-goals
    if (research.length > 0) {
      antiGoals.push('Pesquisar sem objetivo claro de uso imediato');
    }

    if (projects.length > 0 && projects.length > 2) {
      antiGoals.push('Iniciar projetos novos sem finalizar os atuais');
    }

    if (vague.length > 0) {
      antiGoals.push('Trabalhar em tarefas vagas ou sem próximo passo definido');
    }

    if (dependent.length > 0) {
      antiGoals.push('Tentar executar o que depende de decisões ainda não tomadas');
    }

    // Identify productivity theater patterns
    const productivityTheater = this.identifyProductivityTheater(allItems);
    antiGoals.push(...productivityTheater);

    // Always include focus protection
    if (allItems.length > 5) {
      antiGoals.push('Fazer mais de 3 coisas ao mesmo tempo');
    }

    // Ensure we have 2-6 items
    if (antiGoals.length < 2) {
      antiGoals.push('Adicionar tarefas novas antes de concluir as atuais');
      antiGoals.push('Responder a urgências que não são suas');
    }

    return antiGoals.slice(0, 6);
  }

  private identifyProductivityTheater(items: ClassifiedItem[]): string[] {
    const theater: string[] = [];

    const texts = items.map(item => item.content.toLowerCase());

    // Check for optimization without execution
    if (texts.some(t => t.match(/otimizar|melhorar|organizar/) && !t.match(/para\s+/))) {
      theater.push('Otimizar sistemas antes de executar o básico');
    }

    // Check for endless planning
    if (texts.filter(t => t.match(/planejar|definir|pensar/)).length > 2) {
      theater.push('Planejar além do necessário para começar');
    }

    // Check for tool shopping
    if (texts.some(t => t.match(/buscar\s+ferramenta|procurar\s+app|melhor\s+app/))) {
      theater.push('Buscar ferramentas perfeitas em vez de usar as que já tem');
    }

    // Check for learning without application
    if (texts.some(t => t.match(/curso|tutorial|aprender/) && !t.match(/para\s+aplicar|para\s+usar/))) {
      theater.push('Consumir conteúdo sem aplicação prática definida');
    }

    return theater;
  }
}
