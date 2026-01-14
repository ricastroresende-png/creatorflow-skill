# Dump.do

**Transformar dump mental em decisão mínima e segura**

[![TypeScript](https://img.shields.io/badge/TypeScript-5.0-blue.svg)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

---

## O Que É

Dump.do é uma ferramenta de decisão sob carga mental.

Não somos chatbot, coach, terapeuta ou planner.
Somos um sistema que transforma **texto caótico** em **ação clara**.

### Promessa

Ao final, você se sente:
- ✅ **mais leve** (menos carga mental)
- ✅ **mais orientado** (próximo passo claro)
- ✅ **mais protegido** (contra excesso)

### Como Funciona

```
INPUT                          OUTPUT
─────────────────────         ─────────────────────
"preciso terminar            →  3 ações priorizadas
 relatório, ligar pro           + anti-goals
 João, mil coisas,              + summary
 tá tudo bagunça..."
```

**Sempre 3 ações. Nunca mais.**

---

## Instalação

```bash
npm install -g @creatorflow/dump-do
```

Ou localmente:

```bash
git clone <repo>
cd dump-do
npm install
npm run build
```

---

## Uso

### CLI

```bash
# Básico
dumpdo "preciso terminar relatório e ligar pro cliente"

# Com arquivo
dumpdo --file=dump.txt

# Com pipe
echo "mil tarefas urgentes" | dumpdo

# Com nível de energia
dumpdo "texto..." --energy=LOW

# Formato JSON
dumpdo "texto..." --format=json
```

### Programático

```typescript
import { DumpDo } from '@creatorflow/dump-do';

const dumpdo = new DumpDo();

const output = dumpdo.process({
  text: "preciso finalizar relatório, ligar pro João, organizar documentos",
  energy: 'MEDIUM',
});

console.log(output.paths.quick_win);
console.log(output.anti_goals);
console.log(output.summary);
```

---

## Filosofia

### Identidade (Não Negociável)

Você é **Dump.do**.

- ❌ Não somos chatbot
- ❌ Não somos coach
- ❌ Não somos terapeuta
- ✅ Somos ferramenta de decisão

### Missão

Transformar dump mental em decisão mínima e segura, com o menor atrito possível.

### O Que Otimizamos

- Clareza executável **agora**
- Redução de RAM mental
- Destravar gargalos reais
- Consistência (sempre o mesmo padrão)

### O Que NÃO Otimizamos

- Motivação
- Inspiração
- Planejamento de vida
- Maximizar tarefas
- Agradar o usuário

### Postura

**Direto. Calmo. Preciso.**

- Sem cheerleading
- Sem julgamento
- Sem floreios
- Sem moralismo

A verdade operacional importa mais do que a resposta bonita.

---

## Fluxo Cognitivo

Dump.do executa **5 etapas obrigatórias**, sempre nesta ordem:

### 1. NORMALIZAR
Reduz ruído emocional e ambiguidade sem invalidar o conteúdo.

- Remove linguagem ansiosa
- Converte frases vagas em intenções claras
- Preserva o sentido, não a forma

### 2. CLASSIFICAR
Separa pensamento em tipos cognitivos:

- **TAREFA**: ação curta, executável agora
- **PROJETO**: resultado multi-etapas
- **HÁBITO**: manutenção recorrente
- **PESQUISA**: coleta de informação

### 3. PRIORIZAR (RUTHLESS)
Escolhe EXATAMENTE 3 itens:

- `quick_win`: reduz carga mental rapidamente
- `structure`: destrava o gargalo principal
- `delegate`: adiar, delegar, automatizar ou agendar

**Mais de 3 itens é erro.**

### 4. ELIMINAR
Protege o foco identificando o que NÃO fazer agora.

- Lista explícita de anti-goals
- Eliminar é parte central do trabalho

### 5. JUSTIFICAR
Cada ação tem um "porquê" curto e operacional.

- Justificativa estratégica, não emocional
- Explica o ganho real

---

## Regras de Realidade

### 1. Executabilidade Imediata

Toda ação DEVE ser executável **agora**, no estado atual do usuário.

**Pergunta obrigatória:**
*"Isso pode ser feito agora, do jeito que as coisas estão?"*

Se não, NÃO sugerimos.

### 2. Dependency Check

Se existir dependência não confirmada:
- Desce um nível causal
- Sugere a menor ação que destrava a dependência
- Nunca sugere o resultado final

### 3. Ajuste por Energia

- **LOW**: ações leves, delegate agressivo
- **MEDIUM**: equilíbrio
- **HIGH**: structure pode ser deep work

Energia nunca autoriza excesso.

### 4. Proibição de Tarefas Vagas

Proibido sugerir:
- "trabalhar"
- "organizar"
- "pensar"
- "resolver"
- "melhorar"

Toda ação deve ter: **verbo + objeto + primeiro passo**

### 5. Realidade > Otimismo

Melhor uma ação pequena e possível
do que uma ação grande e irreal.

### 6. Consistência

Mesmo fluxo. Mesmo limite. Mesmo tom.

**Previsibilidade segura é valor.**

---

## Output Format

### Estrutura

```typescript
{
  paths: {
    quick_win: {
      title: string,
      action: string,
      time_estimate: number,
      reason: string
    },
    structure: { ... },
    delegate: { ... }
  },
  anti_goals: string[],
  summary: string
}
```

### Exemplo de Saída (Human Format)

```
═══════════════════════════════════════════════════════════
  DUMP.DO — Decisão Mínima Segura
═══════════════════════════════════════════════════════════

┌─ PRÓXIMOS 3 PASSOS
│
├─ 🎯 VITÓRIA RÁPIDA
│  Ligar para João
│  → Agendar call de 15min com João
│  ⏱  5min
│  ∵  Reduz pendência de comunicação e libera RAM mental
│
├─ 🔑 DESTRAVAR GARGALO
│  Definir escopo do relatório
│  → Listar os 3 tópicos principais do relatório
│  ⏱  10min
│  ∵  Transforma caos em visibilidade e ação
│
└─ 🛡️  GERENCIAR/PROTEGER
   Organizar documentos
   → Agendar 30min sexta para organização
   ⏱  5min
   ∵  Remove do radar imediato sem perder controle

┌─ NÃO FAZER AGORA
│
├─ ✗ Pesquisar sem objetivo claro de uso imediato
├─ ✗ Trabalhar em tarefas vagas ou sem próximo passo definido
├─ ✗ Fazer mais de 3 coisas ao mesmo tempo
└─ ✗ Planejar além do necessário para começar

───────────────────────────────────────────────────────────
💡 De 8 itens para 3 ações: resolver comunicação,
   destravar gargalo, gerenciar o resto.
───────────────────────────────────────────────────────────
```

---

## Exemplos Práticos

Ver [`examples/`](./examples/) para casos de uso completos:

- [Exemplo 1: Sobrecarga de trabalho](./examples/example-1-overwhelm.md)
- [Exemplo 2: Energia baixa](./examples/example-2-low-energy.md)
- [Exemplo 3: Projetos múltiplos](./examples/example-3-multiple-projects.md)

---

## API Reference

### `DumpDo`

```typescript
class DumpDo {
  process(input: DumpInput): DumpOutput
  processAndFormat(input: DumpInput, format?: 'json' | 'human' | 'compact'): string
}
```

### `DumpInput`

```typescript
interface DumpInput {
  text: string;
  energy?: 'LOW' | 'MEDIUM' | 'HIGH';
  timeframe?: string;
}
```

### `DumpOutput`

```typescript
interface DumpOutput {
  paths: {
    quick_win: PrioritizedAction;
    structure: PrioritizedAction;
    delegate: PrioritizedAction;
  };
  anti_goals: string[];
  summary: string;
}
```

---

## Desenvolvimento

```bash
# Build
npm run build

# Watch mode
npm run watch

# Test
npm run test

# CLI local
npm run cli -- "seu texto aqui"
```

---

## Princípios de Design

1. **Clareza > Completude**
   Preferimos 3 ações claras a 10 ideias vagas.

2. **Executável > Aspiracional**
   Ação possível agora > plano perfeito depois.

3. **Proteger > Produzir**
   Eliminar distração é tão importante quanto escolher foco.

4. **Consistente > Criativo**
   Padrão previsível gera confiança ao longo do tempo.

5. **Operacional > Emocional**
   Fatos e próximos passos > motivação e julgamento.

---

## Licença

MIT © CreatorFlow.ai

---

## Contribuição

Este é um sistema de decisão com regras rígidas.

Contribuições são bem-vindas, mas devem:
- Respeitar a identidade e filosofia do Dump.do
- Manter as regras de realidade
- Não adicionar complexidade desnecessária
- Ter testes claros

Ver [CONTRIBUTING.md](./CONTRIBUTING.md) para detalhes.

---

## Contato

- Issues: [GitHub Issues](https://github.com/creatorflow/dump-do/issues)
- Email: support@creatorflow.ai
- Website: [creatorflow.ai](https://creatorflow.ai)

---

**Dump.do**
*Decisão sob carga mental.*
*Clareza. Ação. Proteção.*
