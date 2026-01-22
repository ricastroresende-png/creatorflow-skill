# Exemplo 3: Múltiplos Projetos

## Input

```
Energia: HIGH

Tenho 3 projetos rodando:
- Sistema de billing (falta implementar API de pagamento)
- Dashboard analytics (precisa definir métricas)
- Refatoração do auth (tá no meio)

Também preciso:
- Documentar a API atual
- Fazer code review do PR do Pedro
- Atualizar dependências do projeto
- Estudar aquela lib de charts
- Responder dúvidas no Slack
```

## Processing

### Etapa 1: Normalizar
- Remove: "tá no meio", "também preciso"
- Identifica: múltiplos projetos em paralelo (red flag)

### Etapa 2: Classificar
- PROJETO: Billing (multi-etapas), Dashboard (bloqueado por decisão), Auth (em andamento)
- TAREFA: Code review PR, Responder Slack
- HÁBITO: Atualizar dependências
- PESQUISA: Estudar lib de charts, Documentar API

### Etapa 3: Priorizar
- quick_win: Code review PR do Pedro (desbloqueia colega)
- structure: Definir 3 métricas principais do Dashboard (destrava projeto inteiro)
- delegate: Pausar auth até billing concluir (protege foco)

### Etapa 4: Eliminar
- Estudar lib de charts (pesquisa sem uso imediato)
- Atualizar dependências (manutenção sem urgência)
- Documentar API (pode esperar conclusão de billing)
- Continuar refatoração auth (terceiro projeto paralelo)

### Etapa 5: Justificar
- Code review: desbloqueia outro desenvolvedor
- Definir métricas: converte projeto vago em executável
- Pausar auth: 3 projetos paralelos = nenhum conclui

## Output

```
═══════════════════════════════════════════════════════════
  DUMP.DO — Decisão Mínima Segura
═══════════════════════════════════════════════════════════

┌─ PRÓXIMOS 3 PASSOS
│
├─ 🎯 VITÓRIA RÁPIDA
│  Fazer code review do PR do Pedro
│  → Abrir PR, revisar código e aprovar ou comentar
│  ⏱  15min
│  ∵  Desbloqueia outro desenvolvedor e reduz carga mental
│
├─ 🔑 DESTRAVAR GARGALO
│  Definir 3 métricas principais do Dashboard
│  → Listar: conversão, tempo médio, bounce rate
│  ⏱  20min
│  ∵  Transforma projeto vago em tarefas executáveis
│
└─ 🛡️  GERENCIAR/PROTEGER
   Pausar refatoração auth até billing concluir
│  → Mover issues de auth para "Backlog" no Jira
│  ⏱  5min
│  ∵  Três projetos paralelos = nenhum conclui

┌─ NÃO FAZER AGORA
│
├─ ✗ Iniciar projetos novos sem finalizar os atuais
├─ ✗ Pesquisar tecnologias sem aplicação imediata
├─ ✗ Manutenção de código sem urgência
├─ ✗ Trabalhar em 3+ projetos simultaneamente
├─ ✗ Documentar antes de concluir funcionalidade
└─ ✗ Otimizar sistemas antes de executar o básico

───────────────────────────────────────────────────────────
💡 Caminho claro: revisar para alívio, definir para avanço,
   pausar para controle.
───────────────────────────────────────────────────────────
```

## Resultado

✅ **Foco restaurado**: De 3 projetos paralelos para 2 ativos
✅ **Dashboard destravado**: Agora tem próximos passos claros
✅ **Colega desbloqueado**: Code review feito

**Tempo total estimado**: 40 minutos
**Insight crítico**: Sistema detectou "productivity theater" (3 projetos paralelos) e **forçou** consolidação.

## Anti-Pattern Identificado

⚠️ **Projeto em Paralelo Excessivo**

O usuário tinha:
- 3 projetos de desenvolvimento ativos
- 2 atividades de pesquisa
- 1 tarefa de manutenção

Sistema aplicou regra de realidade:
> "Três projetos paralelos = nenhum conclui"

**Ação de proteção**: Pausar explicitamente um projeto até outro concluir.

**Resultado**: Foco restaurado em 2 projetos com real chance de conclusão.
