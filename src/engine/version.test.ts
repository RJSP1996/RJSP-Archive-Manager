import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { APP_VERSION } from '../version';

test('program version matches package.json, desktop wrapper, preload, and build scripts', () => {
  const root = process.cwd();
  const rootPkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const desktopPkg = JSON.parse(fs.readFileSync(path.join(root, 'desktop', 'package.json'), 'utf8'));
  const preload = fs.readFileSync(path.join(root, 'desktop', 'preload.cjs'), 'utf8');
  const bat = fs.readFileSync(path.join(root, 'desktop', 'build-windows.bat'), 'utf8');
  const ps1 = fs.readFileSync(path.join(root, 'desktop', 'build-windows.ps1'), 'utf8');

  assert.equal(rootPkg.version, APP_VERSION);
  assert.equal(desktopPkg.version, APP_VERSION);
  assert.ok(preload.includes(`version: '${APP_VERSION}'`));
  assert.ok(bat.includes(`APP_VERSION=${APP_VERSION}`));
  assert.ok(ps1.includes(`$AppVersion = "${APP_VERSION}"`));
});

test('packaged downloadable build kit artifacts exist and match current version', () => {
  const manifestPath = path.join(process.cwd(), 'public', 'downloads', 'build-kit-manifest.json');
  assert.ok(fs.existsSync(manifestPath), 'build-kit-manifest.json must exist');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.equal(manifest.version, APP_VERSION);
  assert.ok(manifest.includesPrebuiltDist);
  assert.ok(fs.existsSync(path.join(process.cwd(), 'public', 'downloads', manifest.zip.filename)));
  assert.ok(fs.existsSync(path.join(process.cwd(), 'public', 'downloads', manifest.bat.filename)));
  assert.ok(manifest.zip.sizeBytes > 10000);
  assert.equal(manifest.zip.sha256.length, 64);
});
