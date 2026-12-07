// Local moderator only. Directory must be outside the public repository.
// Each file name is a private, operator-assigned unique participant key.
// Do not commit or upload submission files. No assertion of authenticity.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, relative, isAbsolute, sep } from 'node:path';
const dir = resolve(process.argv[2] ?? '');
const output = resolve(process.argv[3] ?? 'data/world/community-release.json');
const rel = relative(process.cwd(), dir);
if (
  !process.argv[2] ||
  rel === '' ||
  (!rel.startsWith('..' + sep) && rel !== '..' && !isAbsolute(rel))
)
  throw new Error('Submission directory must be outside repository');
const regions =
  'seoul busan daegu incheon gwangju daejeon ulsan sejong gyeonggi gangwon chungbuk chungnam jeonbuk jeonnam gyeongbuk gyeongnam jeju'.split(
    ' ',
  );
const achievements = 'first-postcard all-postcards first-discovery garden-bloom first-season'.split(
  ' ',
);
const count = new Map();
for (const f of readdirSync(dir, { withFileTypes: true })) {
  if (!f.isFile() || !/^[a-zA-Z0-9_-]{1,64}\.json$/.test(f.name)) continue;
  const raw = readFileSync(resolve(dir, f.name), 'utf8');
  if (raw.length > 1024) throw new Error('Oversize submission: ' + f.name);
  const s = JSON.parse(raw);
  if (
    Object.keys(s).sort().join(',') !== 'achievements,format,region' ||
    s.format !== 'hobong-community-v1' ||
    !regions.includes(s.region) ||
    !Array.isArray(s.achievements) ||
    s.achievements.length > achievements.length ||
    !s.achievements.every((a) => achievements.includes(a)) ||
    new Set(s.achievements).size !== s.achievements.length
  )
    throw new Error('Invalid submission: ' + f.name);
  for (const a of s.achievements) {
    const key = s.region + ':' + a;
    count.set(key, (count.get(key) ?? 0) + 1);
  }
}
const entries = [...count]
  .filter(([, n]) => n >= 3)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([key, count]) => {
    const [region, achievement] = key.split(':');
    return { region, achievement, count };
  });
writeFileSync(output, JSON.stringify({ version: 1, entries }, null, 2) + '\n');
