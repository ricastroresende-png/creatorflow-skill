# Exemplo 2: Energia Baixa

## Input

```
Energia: LOW

Tô exausto mas tenho mil coisas.
Precisa revisar aquele documento grande.
Tenho reunião às 15h que preciso preparar.
Queria responder a proposta do cliente.
Precisa pensar na estratégia do Q2.
Fazer follow-up com a equipe sobre entregas.
Atualizar o status report pra gerência.
```

## Processing

### Etapa 1: Normalizar
- Remove: "Tô exausto", "mil coisas", "queria"
- Preserva: as ações necessárias

### Etapa 2: Classificar
- TAREFA: Responder proposta, Follow-up equipe, Atualizar status
- PROJETO: Revisar documento grande, Preparar reunião
- PESQUISA: Pensar estratégia Q2

### Etapa 3: Priorizar (ajustado para LOW energy)
- quick_win: Confirmar presença na reunião (2min, sem cognitive load)
- structure: Definir 3 tópicos para reunião (leve, preparatório)
- delegate: Adiar revisão de documento (protege energia)

### Etapa 4: Eliminar
- Revisar documento grande (muito pesado para energia LOW)
- Pensar estratégia Q2 (deep work impossível agora)
- Status report completo (postergar)

### Etapa 5: Justificar
- Confirmar reunião: vitória rápida sem esforço
- 3 tópicos: preparação mínima, não preparação completa
- Adiar revisão: protege energia atual para o essencial

## Output

```
═══════════════════════════════════════════════════════════
  DUMP.DO — Decisão Mínima Segura
═══════════════════════════════════════════════════════════

┌─ PRÓXIMOS 3 PASSOS
│
├─ 🎯 VITÓRIA RÁPIDA
│  Confirmar presença na reunião
│  → Enviar "confirmo presença" no chat
│  ⏱  2min
│  ∵  Vitória rápida que gera momentum
│
├─ 🔑 DESTRAVAR GARGALO
│  Listar 3 tópicos principais para reunião
│  → Abrir documento e anotar 3 pontos-chave
│  ⏱  10min
│  ∵  Preparação mínima suficiente para participar
│
└─ 🛡️  GERENCIAR/PROTEGER
   Adiar revisão de documento grande
   → Agendar para amanhã pela manhã (energia alta)
   ⏱  2min
   ∵  Protege energia atual para o essencial

┌─ NÃO FAZER AGORA
│
├─ ✗ Trabalhar em tarefas cognitivamente pesadas
├─ ✗ Revisar documentos longos
├─ ✗ Fazer planejamento estratégico
├─ ✗ Tarefas que podem esperar até amanhã
└─ ✗ Tentar fazer tudo com energia baixa

───────────────────────────────────────────────────────────
💡 Foco em vitória rápida e proteção de energia:
   confirmar, depois estruturar o essencial.
───────────────────────────────────────────────────────────
```

## Resultado

✅ **Energia protegida**: Só ações leves (14min total)
✅ **Reunião garantida**: Mínimo necessário preparado
✅ **Sem culpa**: Documento conscientemente adiado

**Insight**: Com energia LOW, o sistema **recusa** sugerir deep work e **força** ações de 2-10 minutos. Delegate se torna agressivo.

**Próximo passo**: Amanhã, com energia HIGH, atacar documento e estratégia.
