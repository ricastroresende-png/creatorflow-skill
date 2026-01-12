import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const openaiKey = Deno.env.get('OPENAI_API_KEY')
const supabaseUrl = Deno.env.get('SUPABASE_URL')
const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

const SYSTEM_PROMPT = `You are Dump.do's cognitive noise reduction engine.
Transform chaotic mental dumps into exactly 3 actionable paths.

Output STRICT JSON format:
{
  "analysis": "One sentence summary",
  "paths": [
    {
      "id": "quick_win",
      "title": "Action title (max 5 words)",
      "description": "One sentence instruction",
      "effort_level": "Low",
      "estimated_time": "5 min"
    },
    {
      "id": "structural",
      "title": "Action title",
      "description": "One sentence instruction",
      "effort_level": "High",
      "estimated_time": "20 min"
    },
    {
      "id": "delegation",
      "title": "Action title",
      "description": "One sentence instruction",
      "effort_level": "Low",
      "estimated_time": "5 min"
    }
  ]
}`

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
