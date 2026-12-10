import type { CatalogGap, DaisoCatalog, DtryxCatalog, DtryxCinema } from './types.ts';

export const REGION_NAMES: Record<string, string> = {
  'KR-11': '서울',
  'KR-26': '부산',
  'KR-27': '대구',
  'KR-28': '인천',
  'KR-29': '광주',
  'KR-30': '대전',
  'KR-31': '울산',
  'KR-36': '세종',
  'KR-41': '경기',
  'KR-42': '강원',
  'KR-43': '충북',
  'KR-44': '충남',
  'KR-45': '전북',
  'KR-46': '전남',
  'KR-47': '경북',
  'KR-48': '경남',
  'KR-49': '제주',
};

const FIELDS = ['brandCode', 'name', 'nameEng', 'region'] as const;

/** 이름 비교용 정규화. 디트릭스 이름에는 끝 공백 같은 흔적이 섞여 있습니다. */
export function normalizeName(name: string): string {
  return name.replace(/\s+/g, '');
}

export function label(code: string, cinema: DtryxCinema): string {
  const region = REGION_NAMES[cinema.region] ?? cinema.region;
  return `${cinema.name.trim()} (${cinema.brandCode}/${code}, ${region})`;
}

const byCode = (a: string, b: string): number => a.localeCompare(b);

/** 지난 기준과 비교한 디트릭스 목록 변경 내역 */
export function diffDtryx(before: DtryxCatalog, after: DtryxCatalog): string[] {
  const lines: string[] = [];
  const oldCodes = new Set(Object.keys(before));
  const newCodes = new Set(Object.keys(after));

  for (const code of [...newCodes].filter((c) => !oldCodes.has(c)).sort(byCode)) {
    lines.push(`+ 신규: ${label(code, after[code])}`);
  }
  for (const code of [...oldCodes].filter((c) => !newCodes.has(c)).sort(byCode)) {
    lines.push(`- 삭제: ${label(code, before[code])}`);
  }
  for (const code of [...newCodes].filter((c) => oldCodes.has(c)).sort(byCode)) {
    const changed = FIELDS.filter((f) => before[code][f] !== after[code][f]).map(
      (f) => `${f} '${before[code][f]}'→'${after[code][f]}'`,
    );
    if (changed.length > 0) lines.push(`~ 변경: ${label(code, after[code])}: ${changed.join(', ')}`);
  }
  return lines;
}

/** 디트릭스 목록과 daiso-mcp 카탈로그의 차이 */
export function catalogGap(dtryx: DtryxCatalog, daiso: DaisoCatalog): CatalogGap {
  const codes = Object.keys(dtryx).sort(byCode);
  const missing = codes.filter((c) => !(c in daiso)).map((c) => label(c, dtryx[c]));
  const stale = Object.keys(daiso)
    .filter((c) => !(c in dtryx))
    .sort(byCode)
    .map((c) => `${daiso[c].name} (${daiso[c].brandCode}/${c})`);
  const mismatch = codes
    .filter((c) => c in daiso)
    .filter(
      (c) =>
        dtryx[c].brandCode !== daiso[c].brandCode ||
        normalizeName(dtryx[c].name) !== normalizeName(daiso[c].name),
    )
    .map(
      (c) =>
        `${c}: daiso=${daiso[c].brandCode}/${daiso[c].name} / 디트릭스=${dtryx[c].brandCode}/${dtryx[c].name.trim()}`,
    );
  return { missing, stale, mismatch };
}

/** daiso-mcp 카탈로그 자체가 바뀌었는지 (우리 PR 이 머지되면 여기서 잡힙니다) */
export function daisoChanged(
  before: DaisoCatalog,
  beforeSource: string,
  after: DaisoCatalog,
  afterSource: string,
): boolean {
  if (beforeSource !== afterSource) return true;
  const a = Object.keys(before).sort(byCode).join(',');
  const b = Object.keys(after).sort(byCode).join(',');
  return a !== b;
}
