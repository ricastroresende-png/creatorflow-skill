# 🚀 Guia de Instalação - Conexão React + Supabase Edge Function

## Problema que isso resolve
Seu app React não estava conectando com a IA porque faltava o arquivo `/lib/api.ts` que chama a Edge Function do Supabase.

---

## 📦 Passo 1: Copiar os arquivos

Copie os arquivos desta pasta para o seu projeto React:

```bash
# De dentro do seu projeto React:
cp frontend-files/src/lib/api.ts src/lib/
cp frontend-files/src/lib/supabase.ts src/lib/
cp frontend-files/.env.example .env.local
```

---

## ⚙️ Passo 2: Configurar variáveis de ambiente

Edite o arquivo `.env.local` com suas credenciais do Supabase:

```env
VITE_SUPABASE_URL=https://seu-projeto.supabase.co
VITE_SUPABASE_ANON_KEY=sua-chave-anon-aqui
```

**Como encontrar:**
1. Acesse https://supabase.com/dashboard
2. Selecione seu projeto
3. Vá em **Settings → API**
4. Copie:
   - `Project URL` → `VITE_SUPABASE_URL`
   - `anon/public key` → `VITE_SUPABASE_ANON_KEY`

---

## 🔧 Passo 3: Deploy da Edge Function

Certifique-se que sua Edge Function está deployada:

```bash
# No terminal:
supabase functions deploy process-dump

# Se não tiver o Supabase CLI instalado:
npm install -g supabase

# Login:
supabase login

# Link ao projeto:
supabase link --project-ref seu-project-ref
```

---

## 🔐 Passo 4: Configurar secrets da Edge Function

A Edge Function precisa da chave da OpenAI:

```bash
supabase secrets set OPENAI_API_KEY=sk-sua-chave-openai
```

**Como obter a chave OpenAI:**
1. Acesse https://platform.openai.com/api-keys
2. Crie uma nova chave (se não tiver)
3. Copie e configure o secret acima

---

## ✅ Passo 5: Testar a conexão

No seu código React, o `Processing.tsx` já está correto:

```tsx
import { processDump } from "@/lib/api";

// Dentro do componente:
const result = await processDump(dumpText, energyLevel);
console.log('Resposta da IA:', result);
```

---

## 🐛 Debug se não funcionar

### 1. Verificar logs da Edge Function:
```bash
supabase functions logs process-dump --follow
```

### 2. Testar diretamente via curl:
```bash
curl -X POST 'https://seu-projeto.supabase.co/functions/v1/process-dump' \
  -H "Authorization: Bearer SEU_ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{"input": "teste", "energy_level": "high"}'
```

### 3. Verificar console do browser:
- Abra DevTools (F12)
- Procure por erros de CORS ou 404
- Veja se as logs `🚀 Chamando Edge Function...` aparecem

---

## 📊 Estrutura esperada do projeto React:

```
seu-projeto-react/
├── src/
│   ├── lib/
│   │   ├── api.ts          ← Chama a Edge Function
│   │   └── supabase.ts     ← Cliente Supabase
│   ├── pages/
│   │   └── Processing.tsx  ← Usa processDump()
│   └── contexts/
│       └── DumpContext.tsx
├── .env.local              ← Variáveis de ambiente
└── package.json
```

---

## 🎯 Como funciona o fluxo completo:

1. **User digita no frontend** → DumpContext salva `dumpText` e `energyLevel`
2. **Processing.tsx chama** → `processDump(dumpText, energyLevel)`
3. **api.ts invoca** → Edge Function `process-dump` via `supabase.functions.invoke()`
4. **Edge Function processa** → Chama OpenAI GPT-4o-mini
5. **Resposta volta** → Frontend recebe os 3 caminhos (paths)
6. **Navigate para /paths** → Mostra os resultados

---

## ✨ Pronto!

Agora seu app React está conectado com a IA via Supabase Edge Function.

Se ainda não funcionar, mande os logs do console que eu ajudo a debugar! 🚀
