# Contributing to Dump.do

Obrigado pelo interesse em contribuir com o Dump.do!

## Filosofia

Dump.do é um sistema de decisão com regras rígidas. Contribuições devem:

1. **Respeitar a identidade**
   - Dump.do é ferramenta de decisão, não chatbot/coach/terapeuta
   - Direto, calmo, preciso - sem cheerleading ou julgamento

2. **Manter as regras de realidade**
   - Executabilidade imediata é não-negociável
   - Sempre verificar dependency check
   - Respeitar ajuste por energia
   - Proibir tarefas vagas

3. **Não adicionar complexidade desnecessária**
   - Sempre 3 ações (nunca mais)
   - Clareza > completude
   - Executável > aspiracional

4. **Ter testes claros**
   - Toda mudança deve incluir testes
   - Testes devem validar comportamento, não implementação

## Processo

### 1. Issues

Antes de começar:
- Verifique se já existe issue relacionada
- Descreva claramente o problema ou melhoria
- Explique como isso alinha com a filosofia do Dump.do

### 2. Development

```bash
# Clone e setup
git clone <repo>
cd dump-do
npm install

# Build
npm run build

# Test
npm run test

# Watch mode
npm run watch
```

### 3. Código

**Estrutura:**
- Um arquivo por etapa cognitiva
- Tipos centralizados em `types.ts`
- Testes em `test.ts`

**Padrões:**
- TypeScript strict mode
- Código autodocumentado
- Comentários apenas quando lógica não é óbvia
- Nomes em português quando relacionado ao domínio

### 4. Testes

Toda mudança DEVE incluir teste que valida:
- O comportamento esperado
- As regras de realidade aplicadas
- O formato de saída

```typescript
function testMinhaMudanca() {
  console.log('=== Test: Minha Mudança ===\n');

  const dumpdo = new DumpDo();
  const output = dumpdo.process({ ... });

  // Validações
  console.log('Expectativa atendida?', ...);
  console.log('\n✅ Test passed\n');
}
```

### 5. Pull Request

**Título:** Descreva claramente a mudança

**Descrição deve incluir:**
- Por que essa mudança é necessária
- Como ela alinha com a filosofia do Dump.do
- Quais regras de realidade foram consideradas
- Resultados dos testes

**Checklist:**
- [ ] Código compila sem erros
- [ ] Todos os testes passam
- [ ] Novos testes adicionados se necessário
- [ ] Documentação atualizada se necessário
- [ ] Segue a filosofia do Dump.do

## Tipos de Contribuições

### ✅ Bem-vindas

- **Bug fixes**: Correções que mantêm a filosofia
- **Melhorias no fluxo cognitivo**: Que aumentam precisão sem complexidade
- **Novos padrões de detecção**: Para vague verbs, productivity theater, etc.
- **Melhorias de performance**: Sem adicionar complexidade
- **Documentação**: Clareza e exemplos práticos
- **Testes**: Cobertura de edge cases

### ⚠️ Precisam discussão

- **Novos formatos de output**: Deve manter clareza
- **Ajustes nas regras de priorização**: Deve validar com exemplos
- **Mudanças no contrato de saída**: Requer forte justificativa

### ❌ Não serão aceitas

- **Mais de 3 ações**: Viola princípio fundamental
- **Motivação/cheerleading**: Conflita com identidade
- **Planejamento extenso**: Dump.do é para decisão imediata
- **Configuração excessiva**: Preferimos opiniões fortes e padrões claros
- **Features "nice to have"**: Minimalismo é valor

## Exemplos de Boas Contribuições

### Exemplo 1: Novo Padrão de Detecção

```typescript
// Adicionar detecção de "analysis paralysis"
if (texts.filter(t => t.match(/analisar|avaliar|considerar/)).length > 3) {
  theater.push('Analisar sem definir critérios de decisão');
}
```

**Por quê?** Identifica productivity theater comum, mantém filosofia.

### Exemplo 2: Melhoria no Normalizer

```typescript
// Melhor detecção de urgência falsa
if (text.match(/urgente|emergência/) && !text.match(/prazo|deadline/)) {
  // Marcar como potencial urgência manufaturada
}
```

**Por quê?** Aumenta precisão na normalização, alinha com "realidade > otimismo".

### Exemplo 3: Novo Teste

```typescript
function testDependencyDetection() {
  // Validar que sistema detecta dependências não resolvidas
  // e desce um nível causal
}
```

**Por quê?** Garante regra de realidade crítica.

## Princípios de Design

Lembre-se sempre:

1. **Clareza > Completude**
2. **Executável > Aspiracional**
3. **Proteger > Produzir**
4. **Consistente > Criativo**
5. **Operacional > Emocional**

## Dúvidas?

Abra uma issue para discussão antes de começar desenvolvimento.

---

**Obrigado por contribuir com Dump.do!**

*Decisão sob carga mental. Clareza. Ação. Proteção.*
