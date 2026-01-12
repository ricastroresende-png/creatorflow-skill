# 🚀 Setup Completo - Dump.do + Supabase + OpenAI

Este repositório contém a solução completa para conectar seu app React com a IA via Supabase Edge Functions.

---

## 📁 Estrutura do Projeto

```
creatorflow-skill/
├── supabase/
│   └── functions/
│       └── process-dump/
│           └── index.ts          # Edge Function que processa dumps com OpenAI
│
└── frontend-files/               # ⭐ ARQUIVOS PARA COPIAR NO REACT
    ├── src/lib/
    │   ├── api.ts                # Chama a Edge Function
    │   └── supabase.ts           # Cliente Supabase
    ├── .env.example              # Variáveis de ambiente
    └── INSTALACAO.md             # Guia completo de instalação
```

---

## 🎯 O que esse setup resolve?

**Problema:** O app React não estava conectando com a IA porque faltava o arquivo `/lib/api.ts`.

**Solução:** Este repo contém:
- ✅ Edge Function corrigida (`process-dump`)
- ✅ Arquivo `api.ts` que faz a chamada correta
- ✅ Cliente Supabase configurado
- ✅ Fallback em caso de erro
- ✅ Logs de debug detalhados

---

## 🚀 Quick Start

### 1. Deploy da Edge Function

```bash
# Instale o Supabase CLI (se ainda não tiver)
npm install -g supabase

# Login
supabase login

# Link ao seu projeto
supabase link --project-ref seu-project-ref

# Deploy
supabase functions deploy process-dump

# Configure secrets
supabase secrets set OPENAI_API_KEY=sk-sua-chave-aqui
```

### 2. Configure o Frontend

Copie os arquivos de `frontend-files/` para seu projeto React:

```bash
# De dentro do seu projeto React:
cp -r ../creatorflow-skill/frontend-files/src/lib src/
cp ../creatorflow-skill/frontend-files/.env.example .env.local
```

Edite `.env.local` com suas credenciais do Supabase.

### 3. Teste!

```bash
# No frontend:
npm run dev

# Vá para /dump, escreva algo e veja os logs:
# 🚀 Chamando Edge Function process-dump...
# ✅ Resposta recebida: { paths: [...] }
```

---

## 🔧 Comandos Úteis

### Ver logs da Edge Function:
```bash
supabase functions logs process-dump --follow
```

### Testar Edge Function diretamente:
```bash
curl -X POST 'https://seu-projeto.supabase.co/functions/v1/process-dump' \
  -H "Authorization: Bearer SEU_ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{"input": "preciso organizar meu projeto", "energy_level": "medium"}'
```

### Rodar localmente:
```bash
supabase functions serve process-dump --env-file supabase/.env.local
```

---

## 📊 Fluxo Completo

```
User Input (Frontend)
    ↓
DumpContext salva dumpText + energyLevel
    ↓
Processing.tsx → processDump(dumpText, energyLevel)
    ↓
api.ts → supabase.functions.invoke('process-dump')
    ↓
Edge Function → OpenAI GPT-4o-mini
    ↓
Resposta com 3 paths
    ↓
Frontend exibe em /paths
```

---

## 🐛 Troubleshooting

### Erro 404 na Edge Function
- Verifique se o deploy foi feito: `supabase functions list`
- Confirme o nome da função: `process-dump`

### Erro de CORS
- A Edge Function já tem CORS configurado
- Verifique se está usando `supabase.functions.invoke()` e não `fetch()` diretamente

### OpenAI retorna erro
- Verifique se o secret está configurado: `supabase secrets list`
- Confirme se a chave OpenAI está válida e com créditos

### Frontend não chama a função
- Veja o console do browser (F12)
- Procure por logs `🚀 Chamando Edge Function...`
- Verifique se `.env.local` está configurado corretamente

---

## 📝 Variáveis de Ambiente

### Frontend (.env.local):
```env
VITE_SUPABASE_URL=https://seu-projeto.supabase.co
VITE_SUPABASE_ANON_KEY=sua-chave-anon
```

### Edge Function (Supabase Secrets):
```bash
OPENAI_API_KEY=sk-sua-chave-openai
SUPABASE_URL=auto-configured
SUPABASE_SERVICE_ROLE_KEY=auto-configured
```

---

## ✨ Features

- ✅ Conexão React ↔ Supabase Edge Function
- ✅ Integração com OpenAI GPT-4o-mini
- ✅ Salva dumps no banco de dados
- ✅ Suporta usuário anônimo (sem login)
- ✅ Fallback em caso de erro
- ✅ CORS configurado
- ✅ Logs detalhados para debug
- ✅ TypeScript completo

---

## 📚 Documentação Adicional

- [Guia de Instalação Completo](frontend-files/INSTALACAO.md)
- [Supabase Edge Functions Docs](https://supabase.com/docs/guides/functions)
- [OpenAI API Reference](https://platform.openai.com/docs/api-reference)

---

## 🎉 Pronto!

Agora seu Dump.do está 100% funcional com IA integrada! 🚀

Se tiver dúvidas, abra uma issue ou me chame.
