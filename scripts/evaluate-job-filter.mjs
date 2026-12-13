// Measure the post-level job filter on the stored labeled sample.
//
// Usage:
//   node scripts/evaluate-job-filter.mjs [--json]
//
// The sample is evidence, not a runtime input: start.mjs never reads it.

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { analyze } from '../start.mjs';
import { classifyPost } from './job-filter.mjs';

const SAMPLE = fileURLToPath(new URL('../evidence/job-posts-labeled.json', import.meta.url));

export function evaluate(sample) {
  const rows = sample.posts.map((post) => {
    // Same input shape as start.mjs: hints are part of the post contract.
    const prediction = classifyPost({ ...post, hints: analyze(post.text) });
    return {
      channel: post.channel,
      id: post.id,
      url: post.url,
      expected: post.label === 'job',
      predicted: prediction.isJob,
      score: prediction.score,
      signals: prediction.signals,
      text: post.text,
    };
  });
  const tp = rows.filter((row) => row.expected && row.predicted).length;
  const fp = rows.filter((row) => !row.expected && row.predicted).length;
  const fn = rows.filter((row) => row.expected && !row.predicted).length;
  const tn = rows.filter((row) => !row.expected && !row.predicted).length;
  const precision = tp + fp === 0 ? 0 : tp / (tp + fp);
  const recall = tp + fn === 0 ? 0 : tp / (tp + fn);
  const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
  return {
    total: rows.length,
    expectedJobs: tp + fn,
    expectedOther: tn + fp,
    predictedJobs: tp + fp,
    tp,
    fp,
    fn,
    tn,
    precision,
    recall,
    f1,
    falsePositives: rows.filter((row) => !row.expected && row.predicted),
    falseNegatives: rows.filter((row) => row.expected && !row.predicted),
    rows,
  };
}

function preview(text) {
  return String(text ?? '').replace(/\s+/g, ' ').slice(0, 140);
}

function main() {
  const json = process.argv.includes('--json');
  return readFile(SAMPLE, 'utf8').then((text) => {
    const sample = JSON.parse(text);
    const result = evaluate(sample);
    if (json) {
      console.log(JSON.stringify({ ...result, rows: undefined }, null, 2));
      return;
    }
    console.log(`Выборка: ${result.total} постов (${sample.labeledAt}); вакансий ${result.expectedJobs}, остальных ${result.expectedOther}.`);
    console.log(`Предсказано: ${result.predictedJobs} вакансий.`);
    console.log(`TP: ${result.tp}, FP: ${result.fp}, FN: ${result.fn}, TN: ${result.tn}.`);
    console.log(`Precision: ${result.precision.toFixed(3)}`);
    console.log(`Recall: ${result.recall.toFixed(3)}`);
    console.log(`F1: ${result.f1.toFixed(3)}`);
    if (result.falsePositives.length) {
      console.log('\nЛожные срабатывания (важнее пропусков):');
      for (const row of result.falsePositives) {
        console.log(`  ${row.channel}/${row.id} score=${row.score} [${row.signals.join(', ')}] ${preview(row.text)}`);
      }
    }
    if (result.falseNegatives.length) {
      console.log('\nПропущенные вакансии:');
      for (const row of result.falseNegatives) {
        console.log(`  ${row.channel}/${row.id} score=${row.score} [${row.signals.join(', ')}] ${preview(row.text)}`);
      }
    }
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((err) => {
    console.error(`Ошибка: ${err.message}`);
    process.exit(1);
  });
}
