import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const nextVersion = process.argv[2]?.trim();
const releaseNotes = process.argv.slice(3).join(' ').trim() || `Release ${nextVersion}`;

if (!nextVersion || !/^\d+\.\d+\.\d+$/.test(nextVersion)) {
  console.error('Usage: npm run release -- <major.minor.patch> [release notes]');
  process.exit(1);
}

const root = process.cwd();

// 1. Update package.json
const pkgPath = resolve(root, 'package.json');
const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
pkg.version = nextVersion;
writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');

// 2. Update android/app/build.gradle (increment versionCode & sync versionName)
const gradlePath = resolve(root, 'android/app/build.gradle');
let gradle = readFileSync(gradlePath, 'utf8');
const codeMatch = gradle.match(/versionCode\s+(\d+)/);
const nextCode = codeMatch ? Number.parseInt(codeMatch[1], 10) + 1 : 1;
gradle = gradle
  .replace(/versionCode\s+\d+/, `versionCode ${nextCode}`)
  .replace(/versionName\s+"[^"]+"/, `versionName "${nextVersion}"`);
writeFileSync(gradlePath, gradle, 'utf8');

// 3. Update public/version.json
const versionJsonPath = resolve(root, 'public/version.json');
let existingApkUrl = '';
try {
  const existing = JSON.parse(readFileSync(versionJsonPath, 'utf8'));
  existingApkUrl = existing.apkUrl || '';
} catch {
  // ignore
}

writeFileSync(
  versionJsonPath,
  `${JSON.stringify(
    {
      version: nextVersion,
      versionCode: nextCode,
      releasedAt: new Date().toISOString().slice(0, 10),
      releaseNotes,
      apkUrl: existingApkUrl,
    },
    null,
    2,
  )}\n`,
  'utf8',
);

console.log(`Bumped version to v${nextVersion} (versionCode ${nextCode})`);
console.log('Updated: package.json, android/app/build.gradle, public/version.json');
console.log('Next: npm run build && npx cap sync android && git add -A && git commit -m "chore: release v' + nextVersion + '" && git tag v' + nextVersion);

