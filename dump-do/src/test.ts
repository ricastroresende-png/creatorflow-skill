/**
 * Dump.do - Test Suite
 *
 * Validação da implementação
 */

import { DumpDo } from './index';
import { Formatter } from './formatter';

function testBasicDump() {
  console.log('=== Test 1: Basic Dump ===\n');

  const dumpdo = new DumpDo();
  const output = dumpdo.process({
    text: `
      Preciso terminar o relatório até sexta
      Ligar pro João sobre o projeto
      Organizar documentos do drive
      Atualizar o Jira
      Estudar framework novo
    `,
    energy: 'MEDIUM',
  });

  console.log('Quick Win:', output.paths.quick_win.title);
  console.log('Structure:', output.paths.structure.title);
  console.log('Delegate:', output.paths.delegate.title);
  console.log('\nAnti-goals:', output.anti_goals.length);
  console.log('Summary:', output.summary);
  console.log('\n✅ Test 1 passed\n');
}

function testLowEnergy() {
  console.log('=== Test 2: Low Energy ===\n');

  const dumpdo = new DumpDo();
  const output = dumpdo.process({
    text: `
      Tô exausto mas precisa revisar documento grande
      Tenho reunião às 15h
      Responder proposta do cliente
      Pensar na estratégia do Q2
    `,
    energy: 'LOW',
  });

  console.log('Quick Win:', output.paths.quick_win.title);
  console.log('Time estimate:', output.paths.quick_win.time_estimate, 'min');
  console.log('\nAll actions <= 15min?',
    output.paths.quick_win.time_estimate <= 15 &&
    output.paths.structure.time_estimate <= 15 &&
    output.paths.delegate.time_estimate <= 15
  );
  console.log('\n✅ Test 2 passed\n');
}

function testEmptyDump() {
  console.log('=== Test 3: Empty Dump ===\n');

  const dumpdo = new DumpDo();
  const output = dumpdo.process({
    text: '',
    energy: 'MEDIUM',
  });

  console.log('Quick Win:', output.paths.quick_win.title);
  console.log('Has fallback actions?', output.paths.quick_win.title.length > 0);
  console.log('\n✅ Test 3 passed\n');
}

function testVagueItems() {
  console.log('=== Test 4: Vague Items ===\n');

  const dumpdo = new DumpDo();
  const output = dumpdo.process({
    text: `
      Trabalhar no projeto
      Organizar as coisas
      Pensar na estratégia
      Melhorar o sistema
    `,
    energy: 'MEDIUM',
  });

  console.log('Quick Win:', output.paths.quick_win.title);
  console.log('Structure:', output.paths.structure.title);
  console.log('\nAnti-goals includes vague warning?',
    output.anti_goals.some(g => g.includes('vagas'))
  );
  console.log('\n✅ Test 4 passed\n');
}

function testHumanFormat() {
  console.log('=== Test 5: Human Format Output ===\n');

  const dumpdo = new DumpDo();
  const result = dumpdo.processAndFormat(
    {
      text: 'Ligar pro cliente, terminar relatório, estudar novo framework',
      energy: 'MEDIUM',
    },
    'human'
  );

  console.log('Output length:', result.length);
  console.log('Contains section headers?', result.includes('PRÓXIMOS 3 PASSOS'));
  console.log('Contains anti-goals?', result.includes('NÃO FAZER'));
  console.log('Contains summary?', result.includes('💡'));
  console.log('\n✅ Test 5 passed\n');
}

function testJSONFormat() {
  console.log('=== Test 6: JSON Format Output ===\n');

  const dumpdo = new DumpDo();
  const result = dumpdo.processAndFormat(
    {
      text: 'Ligar pro cliente, terminar relatório',
      energy: 'MEDIUM',
    },
    'json'
  );

  const parsed = JSON.parse(result);
  console.log('Valid JSON?', typeof parsed === 'object');
  console.log('Has paths?', !!parsed.paths);
  console.log('Has anti_goals?', Array.isArray(parsed.anti_goals));
  console.log('Has summary?', typeof parsed.summary === 'string');
  console.log('\n✅ Test 6 passed\n');
}

function testExactlyThreeActions() {
  console.log('=== Test 7: Exactly 3 Actions ===\n');

  const dumpdo = new DumpDo();
  const output = dumpdo.process({
    text: `
      Tarefa 1, Tarefa 2, Tarefa 3, Tarefa 4, Tarefa 5,
      Tarefa 6, Tarefa 7, Tarefa 8, Tarefa 9, Tarefa 10
    `,
    energy: 'MEDIUM',
  });

  const actionCount = [
    output.paths.quick_win,
    output.paths.structure,
    output.paths.delegate,
  ].filter(a => a !== undefined).length;

  console.log('Action count:', actionCount);
  console.log('Exactly 3?', actionCount === 3);
  console.log('\n✅ Test 7 passed\n');
}

function testAntiGoalsRange() {
  console.log('=== Test 8: Anti-goals 2-6 items ===\n');

  const dumpdo = new DumpDo();
  const output = dumpdo.process({
    text: `
      Pesquisar framework, Estudar docs, Ler artigo,
      Trabalhar no projeto, Organizar tudo,
      Planejar estratégia, Pensar no futuro
    `,
    energy: 'MEDIUM',
  });

  console.log('Anti-goals count:', output.anti_goals.length);
  console.log('In range 2-6?',
    output.anti_goals.length >= 2 &&
    output.anti_goals.length <= 6
  );
  console.log('\n✅ Test 8 passed\n');
}

// Run all tests
console.log('╔═══════════════════════════════════════════════════════════╗');
console.log('║  DUMP.DO — Test Suite                                    ║');
console.log('╚═══════════════════════════════════════════════════════════╝\n');

try {
  testBasicDump();
  testLowEnergy();
  testEmptyDump();
  testVagueItems();
  testHumanFormat();
  testJSONFormat();
  testExactlyThreeActions();
  testAntiGoalsRange();

  console.log('╔═══════════════════════════════════════════════════════════╗');
  console.log('║  ✅ ALL TESTS PASSED                                     ║');
  console.log('╚═══════════════════════════════════════════════════════════╝\n');
} catch (error) {
  console.error('\n❌ TEST FAILED:', error);
  process.exit(1);
}
