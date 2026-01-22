/**
 * Dump.do - Output Formatter
 *
 * Formata saída seguindo o contrato especificado.
 */

import { DumpOutput, PrioritizedAction } from './types';

export class Formatter {
  format(output: DumpOutput): string {
    return JSON.stringify(output, null, 2);
  }

  formatHuman(output: DumpOutput): string {
    let result = '';

    // Paths
    result += '═══════════════════════════════════════════════════════════\n';
    result += '  DUMP.DO — Decisão Mínima Segura\n';
    result += '═══════════════════════════════════════════════════════════\n\n';

    result += '┌─ PRÓXIMOS 3 PASSOS\n│\n';

    // Quick Win
    result += '├─ 🎯 VITÓRIA RÁPIDA\n';
    result += `│  ${output.paths.quick_win.title}\n`;
    result += `│  → ${output.paths.quick_win.action}\n`;
    result += `│  ⏱  ${output.paths.quick_win.time_estimate}min\n`;
    result += `│  ∵  ${output.paths.quick_win.reason}\n`;
    result += '│\n';

    // Structure
    result += '├─ 🔑 DESTRAVAR GARGALO\n';
    result += `│  ${output.paths.structure.title}\n`;
    result += `│  → ${output.paths.structure.action}\n`;
    result += `│  ⏱  ${output.paths.structure.time_estimate}min\n`;
    result += `│  ∵  ${output.paths.structure.reason}\n`;
    result += '│\n';

    // Delegate
    result += '└─ 🛡️  GERENCIAR/PROTEGER\n';
    result += `   ${output.paths.delegate.title}\n`;
    result += `   → ${output.paths.delegate.action}\n`;
    result += `   ⏱  ${output.paths.delegate.time_estimate}min\n`;
    result += `   ∵  ${output.paths.delegate.reason}\n`;
    result += '\n';

    // Anti-goals
    result += '┌─ NÃO FAZER AGORA\n│\n';
    output.anti_goals.forEach((goal, index) => {
      const prefix = index === output.anti_goals.length - 1 ? '└─' : '├─';
      result += `${prefix} ✗ ${goal}\n`;
    });
    result += '\n';

    // Summary
    result += '───────────────────────────────────────────────────────────\n';
    result += `💡 ${output.summary}\n`;
    result += '───────────────────────────────────────────────────────────\n';

    return result;
  }

  formatCompact(output: DumpOutput): string {
    let result = '';

    result += '=== DUMP.DO ===\n\n';

    result += '🎯 QUICK WIN\n';
    result += `${output.paths.quick_win.action} (${output.paths.quick_win.time_estimate}min)\n\n`;

    result += '🔑 STRUCTURE\n';
    result += `${output.paths.structure.action} (${output.paths.structure.time_estimate}min)\n\n`;

    result += '🛡️ DELEGATE\n';
    result += `${output.paths.delegate.action} (${output.paths.delegate.time_estimate}min)\n\n`;

    result += '✗ NÃO FAZER:\n';
    output.anti_goals.forEach(goal => {
      result += `  - ${goal}\n`;
    });

    result += `\n💡 ${output.summary}\n`;

    return result;
  }
}
