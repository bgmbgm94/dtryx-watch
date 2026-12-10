/**
 * 디트릭스 극장 목록 변경 감시
 *
 * 디트릭스 목록을 지난 기준(state.json)과 daiso-mcp main 카탈로그에 비교해 report.md 를 남깁니다.
 *
 *   node src/watch.ts                    확인 + 기준 저장 + 변경 시 Windows 알림
 *   node src/watch.ts --no-notify        알림 없이
 *   node src/watch.ts --dry-run          기준을 저장하지 않음
 *   node src/watch.ts --data-dir local   상태 폴더 지정 (기본 data)
 *
 * 종료 코드: 0 변경 없음 / 10 변경 있음 / 2 조회 실패
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { catalogGap, daisoChanged, diffDtryx } from './compare.ts';
import { toast } from './notify.ts';
import { fetchDaiso, fetchDtryx } from './sources.ts';
import type { CatalogGap, WatchState } from './types.ts';

export const EXIT = { unchanged: 0, fetchFailed: 2, changed: 10 } as const;

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function nowKst(): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Seoul',
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date());
}

function section(title: string, lines: string[]): string[] {
  return [`## ${title}`, ...(lines.length > 0 ? lines : ['없음']), ''];
}

export function buildReport(args: {
  at: string;
  first: boolean;
  dtryxCount: number;
  daisoCount: number;
  daisoSource: string;
  changes: string[];
  daisoChange: { before: number; after: number } | null;
  gap: CatalogGap;
}): string {
  const out = [
    `# 디트릭스 감시 ${args.at}`,
    '',
    `디트릭스 ${args.dtryxCount}곳 / daiso-mcp main ${args.daisoCount}곳 (\`${args.daisoSource}\`)`,
    '',
  ];
  if (args.first) out.push('첫 실행: 기준 스냅샷을 만들었습니다.', '');
  out.push(...section('지난 확인 이후 디트릭스 변경', args.changes));
  if (args.daisoChange) {
    out.push(`## daiso-mcp 카탈로그 변경: ${args.daisoChange.before} → ${args.daisoChange.after}곳`, '');
  }
  out.push(...section(`daiso-mcp 에 없는 극장 (${args.gap.missing.length})`, args.gap.missing));
  out.push(...section(`daiso-mcp 에만 있는 극장 = 디트릭스에서 빠짐 (${args.gap.stale.length})`, args.gap.stale));
  out.push(...section(`이름·브랜드 불일치 (${args.gap.mismatch.length})`, args.gap.mismatch));
  return out.join('\n');
}

async function main(): Promise<number> {
  const { values } = parseArgs({
    options: {
      'no-notify': { type: 'boolean', default: false },
      'dry-run': { type: 'boolean', default: false },
      'data-dir': { type: 'string', default: 'data' },
    },
  });
  const dataDir = isAbsolute(values['data-dir']) ? values['data-dir'] : join(ROOT, values['data-dir']);
  mkdirSync(dataDir, { recursive: true });
  const statePath = join(dataDir, 'state.json');
  const reportPath = join(dataDir, 'report.md');
  const historyPath = join(dataDir, 'history.jsonl');
  const notify = !values['no-notify'];

  const at = nowKst();
  const previous: WatchState | null = existsSync(statePath)
    ? (JSON.parse(readFileSync(statePath, 'utf8')) as WatchState)
    : null;

  let dtryx;
  let daiso;
  try {
    [dtryx, daiso] = await Promise.all([fetchDtryx(), fetchDaiso()]);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    writeFileSync(
      reportPath,
      `# 디트릭스 감시 ${at}\n\n조회 실패: ${message}\n\n` +
        '목록 API 경로나 파라미터가 바뀌었을 수 있습니다. 디트릭스 홈페이지 /cinema/list.do 의 ' +
        'getCinemaList 스크립트를 다시 확인하세요.\n',
    );
    appendFileSync(historyPath, `${JSON.stringify({ at, error: message })}\n`);
    console.error(`조회 실패: ${message}`);
    if (notify) toast('디트릭스 감시: 조회 실패', message.slice(0, 120));
    return EXIT.fetchFailed;
  }

  const changes = previous ? diffDtryx(previous.dtryx, dtryx) : [];
  const daisoMoved =
    previous !== null && daisoChanged(previous.daiso, previous.daisoSource, daiso.catalog, daiso.source);
  const gap = catalogGap(dtryx, daiso.catalog);

  const report = buildReport({
    at,
    first: previous === null,
    dtryxCount: Object.keys(dtryx).length,
    daisoCount: Object.keys(daiso.catalog).length,
    daisoSource: daiso.source,
    changes,
    daisoChange: daisoMoved && previous
      ? { before: Object.keys(previous.daiso).length, after: Object.keys(daiso.catalog).length }
      : null,
    gap,
  });
  writeFileSync(reportPath, `${report}\n`);
  appendFileSync(
    historyPath,
    `${JSON.stringify({
      at,
      dtryx: Object.keys(dtryx).length,
      daiso: Object.keys(daiso.catalog).length,
      changes,
      daisoChanged: daisoMoved,
      missing: gap.missing.length,
      stale: gap.stale.length,
      mismatch: gap.mismatch.length,
    })}\n`,
  );

  if (!values['dry-run']) {
    const state: WatchState = { checkedAt: at, dtryx, daiso: daiso.catalog, daisoSource: daiso.source };
    writeFileSync(statePath, `${JSON.stringify(state, null, 1)}\n`);
  }

  console.log(report);
  const changed = changes.length > 0 || daisoMoved;
  if (changed && notify) {
    const parts: string[] = [];
    if (changes.length > 0) {
      parts.push(`디트릭스 변경 ${changes.length}건: ${changes.slice(0, 2).map((c) => c.slice(2)).join('; ')}`);
    }
    if (daisoMoved && previous) {
      parts.push(`daiso 카탈로그 ${Object.keys(previous.daiso).length}→${Object.keys(daiso.catalog).length}곳`);
    }
    toast('디트릭스 극장 목록 변경', `${parts.join(' / ').slice(0, 200)}  (report.md 확인)`);
  }
  return changed ? EXIT.changed : EXIT.unchanged;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main();
}
