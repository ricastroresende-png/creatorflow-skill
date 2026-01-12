import { supabase } from './supabase';

export interface ProcessDumpResponse {
  dumpId?: string;
  paths: Array<{
    id: string;
    title: string;
    description: string;
    effort_level: string;
    estimated_time: string;
  }>;
  analysis?: string;
}

/**
 * Processa o dump mental chamando a Edge Function do Supabase
 */
export async function processDump(
  dumpText: string,
  energyLevel: string
): Promise<ProcessDumpResponse> {
  try {
    console.log('🚀 Chamando Edge Function process-dump...');

    // Chama a Edge Function do Supabase
    const { data, error } = await supabase.functions.invoke('process-dump', {
      body: {
        input: dumpText,
        energy_level: energyLevel,
      },
    });

    if (error) {
      console.error('❌ Erro ao chamar Edge Function:', error);
      throw error;
    }

    console.log('✅ Resposta recebida:', data);

    // Retorna os caminhos processados
    return {
      paths: data.paths || [],
      analysis: data.analysis,
    };

  } catch (error) {
    console.error('❌ Erro no processDump:', error);

    // Fallback em caso de erro
    return {
      paths: [
        {
          id: 'quick_win',
          title: 'Começar agora',
          description: 'Primeira ação imediata.',
          effort_level: 'Low',
          estimated_time: '5 min',
        },
        {
          id: 'structural',
          title: 'Planejar',
          description: 'Organizar próximos passos.',
          effort_level: 'Medium',
          estimated_time: '15 min',
        },
        {
          id: 'delegation',
          title: 'Pedir ajuda',
          description: 'Delegar ou adiar.',
          effort_level: 'Low',
          estimated_time: '10 min',
        },
      ],
      analysis: 'Processamento padrão (modo offline)',
    };
  }
}
