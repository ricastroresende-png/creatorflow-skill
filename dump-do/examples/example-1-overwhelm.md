# Exemplo 1: Sobrecarga de Trabalho

## Input

```
Energia: MEDIUM

Preciso terminar o relatório trimestral até sexta, mas ainda falta revisar os números do João.
Também tenho que ligar pro cliente sobre o projeto novo, tá atrasado já.
Queria organizar os documentos do drive, tá uma bagunça.
Precisa atualizar o Jira com as tarefas da sprint.
Falar com o time sobre a reunião de planejamento.
Estudar aquele framework novo que todo mundo tá usando.
Responder os emails que ficaram pendentes ontem.
```

## Processing

### Etapa 1: Normalizar
- Remove: "tá atrasado já", "tá uma bagunça", "queria"
- Preserva intenção: comunicar, concluir, organizar

### Etapa 2: Classificar
- TAREFA: Ligar pro cliente, Responder emails, Atualizar Jira
- PROJETO: Terminar relatório trimestral (depende de revisão)
- HÁBITO: Organizar documentos
- PESQUISA: Estudar framework novo

### Etapa 3: Priorizar
- quick_win: Responder emails pendentes (comunicação bloqueadora)
- structure: Solicitar números do João (destrava relatório)
- delegate: Agendar organização de drive (protege foco)

### Etapa 4: Eliminar
- Estudar framework (pesquisa sem objetivo imediato)
- Falar com time (vago - qual objetivo?)
- Organizar drive (pode esperar)

### Etapa 5: Justificar
- Emails: reduz pendência de comunicação
- João: destrava entrega principal
- Agendar: remove do radar sem perder

## Output

```
═══════════════════════════════════════════════════════════
  DUMP.DO — Decisão Mínima Segura
═══════════════════════════════════════════════════════════

┌─ PRÓXIMOS 3 PASSOS
│
├─ 🎯 VITÓRIA RÁPIDA
│  Responder emails pendentes de ontem
│  → Abrir inbox e responder os 3 emails mais críticos
│  ⏱  15min
│  ∵  Reduz pendência de comunicação e libera RAM mental
│
├─ 🔑 DESTRAVAR GARGALO
│  Solicitar números do João para relatório
│  → Enviar mensagem ao João pedindo revisão dos números
│  ⏱  5min
│  ∵  Destrava entrega principal da semana
│
└─ 🛡️  GERENCIAR/PROTEGER
   Agendar organização de drive
   → Bloquear 1h sexta tarde para organização
   ⏱  5min
   ∵  Remove do radar imediato sem perder controle

┌─ NÃO FAZER AGORA
│
├─ ✗ Pesquisar sem objetivo claro de uso imediato
├─ ✗ Trabalhar em tarefas vagas ou sem próximo passo definido
├─ ✗ Iniciar projetos novos sem finalizar os atuais
└─ ✗ Fazer mais de 3 coisas ao mesmo tempo

───────────────────────────────────────────────────────────
💡 De 7 itens para 3 ações: resolver comunicação,
   destravar gargalo, gerenciar o resto.
───────────────────────────────────────────────────────────
```

## Resultado

✅ **Carga mental reduzida**: De 7 preocupações para 3 ações
✅ **Gargalo destravado**: Relatório pode progredir
✅ **Foco protegido**: Distrações explicitamente eliminadas

**Tempo total estimado**: 25 minutos
**Impacto**: Alto (destrava semana inteira)
