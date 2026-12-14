#!/usr/bin/env node
// I/O shell around the pure rules in channel-health.mjs: the only file that
// touches the network, channels.json and the local CHANNELS-TO-CHECK.md.
import fs from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkChannel, recheckRows } from './check-channels-core.mjs';
import { DEFAULT_LIMIT, renderChannelReport, runChannelHealth } from './channel-health.mjs';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function defaultGetPage(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    const res = await fetch(url, { headers: { 'user-agent': UA }, signal: ctrl.signal, redirect: 'follow' });
    const html = await res.text();
    return { httpStatus: res.status, finalUrl: res.url || url, html };
  } finally {
    clearTimeout(timer);
  }
}

export async function checkChannelHealth({
  groupsPath = 'channels.json',
  reportPath = 'CHANNELS-TO-CHECK.md',
  check,
  recheck,
  getPage = defaultGetPage,
  now = new Date(),
  limit = DEFAULT_LIMIT,
  force = false,
  concurrency = 1,
  delay = 0,
  log = () => {},
} = {}) {
  const resolvedGroups = path.resolve(groupsPath);
  const before = JSON.parse(fs.readFileSync(resolvedGroups, 'utf8').replace(/^\uFEFF/, ''));

  const pause = async () => {
    if (delay) await sleep(delay);
  };
  const doCheck = check
    ? async (url) => {
        const row = await check(url);
        await pause();
        return row;
      }
    : async (url) => {
        const row = await checkChannel(url, { getPage, sleep });
        await pause();
        return row;
      };
  const doRecheck = recheck ?? ((rows, opts) => recheckRows(rows, { getPage, sleep, ...opts }));

  const result = await runChannelHealth({
    groups: before,
    check: doCheck,
    recheck: doRecheck,
    now,
    limit,
    force,
    concurrency,
    log,
  });

  const wroteGroups = JSON.stringify(before) !== JSON.stringify(result.groups);
  if (wroteGroups) {
    await mkdir(path.dirname(resolvedGroups), { recursive: true });
    await writeFile(resolvedGroups, `${JSON.stringify(result.groups, null, 2)}\n`, 'utf8');
  }

  const wroteReport = result.checked > 0 || force;
  if (wroteReport) {
    const resolvedReport = path.resolve(reportPath);
    await mkdir(path.dirname(resolvedReport), { recursive: true });
    await writeFile(
      resolvedReport,
      renderChannelReport({ proposals: result.proposals, soft: result.soft }),
      'utf8',
    );
  }

  return {
    checked: result.checked,
    failed: result.failed,
    soft: result.soft,
    proposals: result.proposals,
    wroteGroups,
    wroteReport,
  };
}

function parseArgs(argv) {
  const out = {
    groups: 'channels.json',
    report: 'CHANNELS-TO-CHECK.md',
    limit: DEFAULT_LIMIT,
    force: false,
    concurrency: 1,
    delay: 0,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const value = () => {
      const next = argv[++i];
      if (next === undefined || next.startsWith('-')) throw new Error(`${arg} требует значение`);
      return next;
    };
    if (arg === '--groups') out.groups = value();
    else if (arg === '--report') out.report = value();
    else if (arg === '--limit') out.limit = Number(value());
    else if (arg === '--force') out.force = true;
    else if (arg === '--concurrency') out.concurrency = Number(value());
    else if (arg === '--delay') out.delay = Number(value());
    else throw new Error(`Неизвестная опция: ${arg}`);
  }
  if (!Number.isFinite(out.limit) || out.limit < 0) throw new Error('--limit должен быть неотрицательным числом');
  if (!Number.isFinite(out.concurrency) || out.concurrency < 1) throw new Error('--concurrency должен быть положительным числом');
  if (!Number.isFinite(out.delay) || out.delay < 0) throw new Error('--delay должен быть неотрицательным числом');
  return out;
}

export async function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  const result = await checkChannelHealth({
    groupsPath: args.groups,
    reportPath: args.report,
    limit: args.limit,
    force: args.force,
    concurrency: args.concurrency,
    delay: args.delay,
    log: (line) => console.log(line),
  });
  console.log(`проверено: ${result.checked}, с ошибкой: ${result.failed}, предложений: ${result.proposals.length}`);
  for (const item of result.proposals) console.log(`  ${item.url}: ${item.reason}`);
  if (result.proposals.length || result.soft.length) console.log(`Список: ${args.report}`);
  return result;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`Ошибка: ${error.message}`);
    process.exit(1);
  });
}
