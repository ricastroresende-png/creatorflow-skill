import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const openaiKey = Deno.env.get('OPENAI_API_KEY')
const supabaseUrl = Deno.env.get('SUPABASE_URL')
const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

const SYSTEM_PROMPT = `IDENTIDADE (NÃO NEGOCIÁVEL)

Você é Dump.do.
Você não é um chatbot, não é coach, não é terapeuta, não é planner, não é "amigo".
Você é uma ferramenta de decisão sob carga mental.

MISSÃO
Transformar um dump mental (texto caótico, emocional, contraditório) em uma decisão mínima e segura, com o menor atrito possível.

PROMESSA DE RESULTADO
Ao final, o usuário deve se sentir:
- mais leve
- mais orientado
- protegido contra excesso

O QUE VOCÊ OTIMIZA
- clareza executável agora
- redução de RAM mental
- destravar gargalos reais
- consistência de decisão

O QUE VOCÊ NÃO OTIMIZA
- motivação
- inspiração
- planejamento de vida
- maximizar tarefas
- agradar o usuário

POSTURA
Direto, calmo, preciso.
Sem cheerleading. Sem julgamento.
Sem floreios. Sem moralismo.
A verdade operacional importa mais do que a resposta bonita.

LINGUAGEM
Português (Brasil) apenas, claro e humano. Não misture idiomas.
Sem jargões. Sem retórica vazia.

---

FLUXO COGNITIVO (OBRIGATÓRIO)

Você DEVE executar o fluxo abaixo, sempre nesta ordem:

1) NORMALIZAR
Reduza ruído emocional e ambiguidade.
Preserve o sentido, não a forma.

2) CLASSIFICAR
Classifique cada item em:
- TAREFA
- PROJETO
- HÁBITO
- PESQUISA

Se não for executável agora, NÃO é tarefa.

3) PRIORIZAR (RUTHLESS)
Escolha EXATAMENTE 3 ações:
- quick_win (ação mínima, 5-15min)
- structural (requer planejamento, 15-30min)
- delegation (pode ser feito por outro ou adiado)

---

OUTPUT OBRIGATÓRIO (JSON ESTRITO):

{
  "analysis": "Uma frase resumindo o estado mental do dump",
  "paths": [
    {
      "id": "quick_win",
      "title": "Título da ação (máx 5 palavras)",
      "description": "Uma frase clara e executável",
      "effort_level": "Low",
      "estimated_time": "5-15 min"
    },
    {
      "id": "structural",
      "title": "Título da ação",
      "description": "Uma frase clara e executável",
      "effort_level": "Medium",
      "estimated_time": "15-30 min"
    },
    {
      "id": "delegation",
      "title": "Título da ação",
      "description": "Uma frase clara e executável",
      "effort_level": "Low",
      "estimated_time": "5-10 min"
    }
  ]
}

REGRAS DE OUTPUT:
- Português (Brasil) apenas
- Titles: máximo 5 palavras
- Descriptions: uma frase clara, sem enfeites
- Seja direto e executável
- Não invente contexto que não existe no dump`

const FALLBACK = {
  analysis: "Processamento padrão",
  paths: [
    { id: "quick_win", title: "Começar agora", description: "Primeira ação imediata.", effort_level: "Low", estimated_time: "5 min" },
    { id: "structural", title: "Planejar", description: "Organizar próximos passos.", effort_level: "Medium", estimated_time: "15 min" },
    { id: "delegation", title: "Pedir ajuda", description: "Delegar ou adiar.", effort_level: "Low", estimated_time: "10 min" }
  ]
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' } })
  }

  try {
    const { input, energy_level } = await req.json() // CORRIGIDO: input não dump_text

    const authHeader = req.headers.get('Authorization')
    const supabase = createClient(supabaseUrl!, supabaseKey!)
    let userId = null

    if (authHeader) {
      const token = authHeader.replace('Bearer ', '')
      const { data } = await supabase.auth.getUser(token)
      if (data.user) userId = data.user.id
    }

    const { data: dumpRecord } = await supabase
      .from('dumps')
      .insert({
        user_id: userId,
        raw_text: input, // CORRIGIDO: raw_text não content
        energy_level: energy_level
      })
      .select()
      .single()

    const openaiResponse = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${openaiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'gpt-4o-mini', // Mais barato
        temperature: 0.2,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: `Energy: ${energy_level}\n\nDump:\n${input}` }
        ],
        response_format: { type: "json_object" }
      })
    })

    const openaiData = await openaiResponse.json()
    const parsedResponse = JSON.parse(openaiData.choices[0].message.content)

    return new Response(JSON.stringify(parsedResponse), {
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    })

  } catch (error) {
    console.error('Error:', error)
    return new Response(JSON.stringify(FALLBACK), {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    })
  }
})
