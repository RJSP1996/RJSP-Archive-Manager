import test from 'node:test';
import assert from 'node:assert/strict';
import { isHtmlPayload, validateBatPayload, validateZipPayload } from './verifiedDownload';

const enc = new TextEncoder();

test('rejects 10.7 KB AI Studio HTML interstitial page disguised as ZIP or BAT', () => {
  const html = enc.encode('<!doctype html><html lang="en"><head><title>Preview</title></head></html>'.padEnd(10980, ' '));
  assert.equal(isHtmlPayload(html), true);

  const zipCheck = validateZipPayload(html, 3549429);
  assert.equal(zipCheck.ok, false);
  assert.match(zipCheck.reason ?? '', /HTML page/i);

  const batCheck = validateBatPayload(html, 4083);
  assert.equal(batCheck.ok, false);
  assert.match(batCheck.reason ?? '', /HTML page/i);
});

test('accepts valid ZIP header matching expected size and rejects truncated ZIP', () => {
  const validZip = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00]);
  assert.equal(validateZipPayload(validZip, 8).ok, true);
  assert.equal(validateZipPayload(validZip, 100).ok, false);
  assert.equal(validateZipPayload(new Uint8Array([1, 2, 3, 4])).ok, false);
});

test('accepts valid Windows build script and rejects unrelated text', () => {
  const validBat = enc.encode('@echo off\r\nREM RJSP Archive Manager v2.5.0\r\n');
  assert.equal(validateBatPayload(validBat, validBat.byteLength).ok, true);
  assert.equal(validateBatPayload(enc.encode('hello world')).ok, false);
});
