#!/usr/bin/env node
// Usage: node src/cli.js <logfile|-> [--llm]   (prints Markdown report)
import { readFileSync } from 'node:fs';
import { analyze } from './analyze.js';
import { toMarkdownReport } from './report.js';
import { enhanceWithFireworks } from './llm.js';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--')) ?? '-';
const text = file === '-' ? readFileSync(0, 'utf8') : readFileSync(file, 'utf8');
const analysis = analyze(text);
const llm = args.includes('--llm') ? await enhanceWithFireworks(analysis) : { text: null };
process.stdout.write(toMarkdownReport(analysis, { llmText: llm.text }));
