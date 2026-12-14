#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { validateHealth } from './channel-health.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TME = /^https:\/\/(?:t\.me|telegram\.me)\/[^\s]+$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const CHECK_STATUSES = new Set(['OK', 'BROKEN', 'UNVERIFIED']);

/**
 * Check the data invariants that the channel docs promise. Pure: returns errors
 * and warnings instead of printing, so the tests can run it on fixtures.
 */
export function verifyChannels({
  groups,
  kept,
  removed,
  notReadYet,
  byRole,
  byRoleRaw,
  audit,
  check,
  allowUnclassified = false,
}) {
  const errors = [];
  const warnings = [];
  const roles = new Set();
  const live = new Map();
  let links = 0;

  if (!Array.isArray(groups)) errors.push('channels.json: expected an array of role groups');
  for (const group of groups || []) {
    const role = group?.role;
    if (typeof role !== 'string' || !role) {
      errors.push('channels.json: group without role');
      continue;
    }
    if (typeof group.label !== 'string' || !group.label) {
      errors.push(`channels.json [${role}]: missing label`);
    }
    if (roles.has(role)) errors.push(`channels.json: duplicate role ${role}`);
    roles.add(role);
    if (!Array.isArray(group.channels)) {
      errors.push(`channels.json [${role}]: channels is not an array`);
      continue;
    }
    if (!group.channels.length) warnings.push(`channels.json [${role}]: empty group`);
    for (const url of group.channels) {
      links += 1;
      if (!TME.test(url)) errors.push(`${url}: not a https t.me/telegram.me link`);
      if (live.has(url)) errors.push(`${url}: duplicate (${live.get(url)} and ${role})`);
      live.set(url, role);
      const sources = group.sources?.[url];
      if (!Array.isArray(sources)) errors.push(`${role} ${url}: missing sources entry`);
      else if (!sources.length) warnings.push(`${role} ${url}: empty sources list`);
    }
  }

  if (Array.isArray(groups)) errors.push(...validateHealth(groups));

  if (!allowUnclassified && roles.has('unclassified')) {
    errors.push('channels.json: unclassified group present; assign roles before merging');
  }

  const keptList = kept?.kept;
  if (!Array.isArray(keptList)) errors.push('kept-channels.json: missing kept array');
  const keptUrls = new Set();
  for (const item of keptList || []) {
    if (!item?.url) {
      errors.push('kept-channels.json: entry without url');
      continue;
    }
    if (!TME.test(item.url)) errors.push(`kept ${item.url}: not a telegram link`);
    if (keptUrls.has(item.url)) errors.push(`kept ${item.url}: duplicate`);
    keptUrls.add(item.url);
    if (item.verdict !== 'keep') errors.push(`kept ${item.url}: verdict must be keep`);
    if (!item.reason) errors.push(`kept ${item.url}: reason required`);
    if (!DATE.test(item.reviewedAt || '')) errors.push(`kept ${item.url}: reviewedAt must be YYYY-MM-DD`);
    if (!live.has(item.url)) errors.push(`kept ${item.url}: not present in channels.json`);
  }

  const removedList = removed?.removed;
  if (!Array.isArray(removedList)) errors.push('removed-channels.json: missing removed array');
  const removedUrls = new Set();
  for (const item of removedList || []) {
    if (!item?.url) {
      errors.push('removed-channels.json: entry without url');
      continue;
    }
    if (!TME.test(item.url)) errors.push(`removed ${item.url}: not a telegram link`);
    if (removedUrls.has(item.url)) errors.push(`removed ${item.url}: duplicate`);
    removedUrls.add(item.url);
    if (!item.reason) errors.push(`removed ${item.url}: reason required`);
    if (!DATE.test(item.removedAt || '')) errors.push(`removed ${item.url}: removedAt must be YYYY-MM-DD`);
    if (live.has(item.url)) errors.push(`removed ${item.url}: still present in channels.json`);
  }

  // Invites we cannot read yet. Not a denylist: an unread channel invite may
  // sit in channels.json again, only an unread group may never be there.
  if (notReadYet !== undefined) {
    if (!Array.isArray(notReadYet?.invites)) {
      errors.push('invites-not-read-yet.json: missing invites array');
    }
    const unread = new Set();
    for (const item of notReadYet?.invites || []) {
      if (!item?.url) {
        errors.push('invites-not-read-yet.json: entry without url');
        continue;
      }
      if (!TME.test(item.url)) {
        errors.push(`invites-not-read-yet.json ${item.url}: not a telegram link`);
      } else if (!/^https:\/\/(?:t\.me|telegram\.me)\/(?:\+|joinchat\/)/i.test(item.url)) {
        errors.push(`invites-not-read-yet.json ${item.url}: not an invite link`);
      }
      if (unread.has(item.url)) errors.push(`invites-not-read-yet.json ${item.url}: duplicate`);
      unread.add(item.url);
      if (item.kind !== 'channel' && item.kind !== 'group') {
        errors.push(`invites-not-read-yet.json ${item.url}: kind must be channel or group`);
      }
      if (!DATE.test(item.checkedAt || '')) {
        errors.push(`invites-not-read-yet.json ${item.url}: checkedAt must be YYYY-MM-DD`);
      }
      if (removedUrls.has(item.url)) {
        errors.push(`invites-not-read-yet.json ${item.url}: also in removed-channels.json`);
      }
      if (item.kind === 'group' && live.has(item.url)) {
        errors.push(`invites-not-read-yet.json ${item.url}: group still present in channels.json`);
      }
    }
  }

  const byRoleUrls = new Set();
  for (const group of byRole?.roles || []) {
    for (const channel of group.channels || []) {
      if (!channel?.url) continue;
      if (byRoleUrls.has(channel.url)) errors.push(`channels-by-role.json: duplicate ${channel.url}`);
      byRoleUrls.add(channel.url);
      const expectedRole = live.get(channel.url);
      if (expectedRole && group.role && group.role !== expectedRole) {
        errors.push(
          `channels-by-role.json: ${channel.url} group ${group.role} does not match channels.json ${expectedRole}`,
        );
      }
    }
  }
  for (const url of live.keys()) if (!byRoleUrls.has(url)) errors.push(`channels-by-role.json: missing ${url}`);
  for (const url of byRoleUrls) if (!live.has(url)) errors.push(`channels-by-role.json: extra ${url}`);

  const auditHash = (audit.match(/SHA-256 of `channels-by-role\.json`: `([a-f0-9]{64})`/) || [])[1];
  if (!auditHash) {
    errors.push('channels-audit.md: SHA-256 line not found');
  } else {
    const actual = crypto.createHash('sha256').update(byRoleRaw).digest('hex');
    if (actual !== auditHash) {
      errors.push(`channels-audit.md: hash mismatch (audit ${auditHash}, file ${actual})`);
    }
  }

  for (const row of check || []) {
    if (!CHECK_STATUSES.has(row.status)) {
      errors.push(`channels_check.json: ${row.url} has unknown status ${row.status}`);
      continue;
    }
    if (row.status === 'BROKEN' && live.has(row.url)) {
      errors.push(`channels_check.json: ${row.url} is BROKEN but still in channels.json`);
    }
    if (row.status === 'UNVERIFIED' && live.has(row.url)) {
      warnings.push(`channels_check.json: ${row.url} is UNVERIFIED (${row.reason}) — recheck manually`);
    }
  }
  const checked = new Set((check || []).map((row) => row.url));
  const unchecked = [...live.keys()].filter((url) => !checked.has(url));
  if (unchecked.length) {
    warnings.push(`channels_check.json: ${unchecked.length} link(s) not in the last check`);
  }

  return {
    errors,
    warnings,
    stats: {
      links,
      roles: roles.size,
      kept: keptList?.length || 0,
      removed: removedList?.length || 0,
      checkRows: check?.length || 0,
    },
  };
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
}

function main() {
  if (process.argv.includes('--help') || process.argv.includes('-h')) {
    console.log('usage: node scripts/verify-channels.mjs [--allow-unclassified]');
    return;
  }
  const allowUnclassified = process.argv.includes('--allow-unclassified');
  try {
    const byRoleRaw = fs.readFileSync(path.join(ROOT, 'evidence', 'channels-by-role.json'), 'utf8');

    const result = verifyChannels({
      groups: readJson(path.join(ROOT, 'channels.json')),
      kept: readJson(path.join(ROOT, 'evidence', 'kept-channels.json')),
      removed: readJson(path.join(ROOT, 'evidence', 'removed-channels.json')),
      notReadYet: readJson(path.join(ROOT, 'evidence', 'invites-not-read-yet.json')),
      byRole: JSON.parse(byRoleRaw.replace(/^\uFEFF/, '')),
      byRoleRaw,
      audit: fs.readFileSync(path.join(ROOT, 'evidence', 'channels-audit.md'), 'utf8'),
      check: readJson(path.join(ROOT, 'evidence', 'channels_check.json')),
      allowUnclassified,
    });

    console.log(
      `channels: ${result.stats.links} links in ${result.stats.roles} roles; ` +
        `kept ${result.stats.kept}, removed ${result.stats.removed}, ` +
        `check rows ${result.stats.checkRows}`,
    );
    for (const warning of result.warnings) console.log(`warn: ${warning}`);
    for (const error of result.errors) console.error(`error: ${error}`);

    if (result.errors.length) {
      console.error(`verify: FAILED (${result.errors.length} error(s))`);
      process.exit(1);
    }
    console.log('verify: OK');
  } catch (error) {
    console.error(`verify: ${error.message}`);
    process.exit(1);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
