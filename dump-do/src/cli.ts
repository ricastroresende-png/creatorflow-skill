#!/usr/bin/env node
/**
 * Dump.do - CLI Interface
 *
 * Usage:
 *   dumpdo "meu texto de dump mental" --energy=LOW
 *   dumpdo --file=dump.txt --format=json
 *   echo "texto" | dumpdo
 */

import * as fs from 'fs';
import * as readline from 'readline';
import { DumpDo } from './index';
import { EnergyLevel } from './types';

interface CLIOptions {
  text?: string;
  file?: string;
  energy: EnergyLevel;
  format: 'json' | 'human' | 'compact';
  help: boolean;
}

function parseArgs(args: string[]): CLIOptions {
  const options: CLIOptions = {
    energy: 'MEDIUM',
    format: 'human',
    help: false,
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];

    if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg.startsWith('--energy=')) {
      const energy = arg.split('=')[1].toUpperCase() as EnergyLevel;
      if (['LOW', 'MEDIUM', 'HIGH'].includes(energy)) {
        options.energy = energy;
      }
    } else if (arg.startsWith('--format=')) {
      const format = arg.split('=')[1].toLowerCase();
      if (['json', 'human', 'compact'].includes(format)) {
        options.format = format as any;
      }
    } else if (arg.startsWith('--file=')) {
      options.file = arg.split('=')[1];
    } else if (!arg.startsWith('-')) {
      options.text = arg;
    }
  }

  return options;
}

function showHelp() {
  console.log(`
╔═══════════════════════════════════════════════════════════╗
║  DUMP.DO — Decisão sob Carga Mental                      ║
╚═══════════════════════════════════════════════════════════╝

USO:
  dumpdo "seu dump mental aqui"
  dumpdo --file=dump.txt
  echo "texto" | dumpdo

OPÇÕES:
  --energy=LEVEL    Nível de energia: LOW, MEDIUM, HIGH
                    (default: MEDIUM)

  --format=FORMAT   Formato de saída: json, human, compact
                    (default: human)

  --file=PATH       Ler dump de arquivo

  --help, -h        Mostrar esta ajuda

EXEMPLOS:
  dumpdo "preciso terminar relatório, ligar pro João, \\
          organizar documentos" --energy=LOW

  dumpdo --file=mental-dump.txt --format=json

  cat backlog.txt | dumpdo --energy=HIGH

FILOSOFIA:
  Você é Dump.do.
  Não somos chatbot, coach ou terapeuta.
  Somos ferramenta de decisão sob carga mental.

  Transformamos caos → decisão mínima segura
  Sempre: 3 ações + anti-goals + summary
  Prioridade: clareza > completude

──────────────────────────────────────────────────────────
`);
}

async function readStdin(): Promise<string> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: false,
    });

    let input = '';
    rl.on('line', (line) => {
      input += line + '\n';
    });

    rl.on('close', () => {
      resolve(input.trim());
    });
  });
}

async function main() {
  const args = process.argv.slice(2);
  const options = parseArgs(args);

  if (options.help) {
    showHelp();
    process.exit(0);
  }

  let text = '';

  // Get input text
  if (options.file) {
    try {
      text = fs.readFileSync(options.file, 'utf-8');
    } catch (error) {
      console.error(`Erro ao ler arquivo: ${options.file}`);
      process.exit(1);
    }
  } else if (options.text) {
    text = options.text;
  } else if (!process.stdin.isTTY) {
    // Read from pipe
    text = await readStdin();
  } else {
    console.error('Erro: Nenhum input fornecido.');
    console.error('Use: dumpdo "texto" ou dumpdo --help');
    process.exit(1);
  }

  if (!text.trim()) {
    console.error('Erro: Input vazio.');
    process.exit(1);
  }

  // Process dump
  const dumpdo = new DumpDo();
  const result = dumpdo.processAndFormat(
    { text, energy: options.energy },
    options.format
  );

  console.log(result);
}

main().catch((error) => {
  console.error('Erro inesperado:', error.message);
  process.exit(1);
});
