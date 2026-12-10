import type { DaisoCatalog, DtryxCatalog } from './types.ts';

/**
 * 디트릭스 홈페이지 극장 찾기 화면이 쓰는 목록 API 입니다. 문서화된 공개 API 는 아닙니다.
 * 홈페이지 경유 주소(www.dtryx.com/cinema/cinema_list.do)는 내부 요청 헤더가 응답에 섞여 나오므로
 * 쓰지 않습니다. 응답에서는 Recordset 의 필요한 필드만 남깁니다.
 */
export const DTRYX_LIST_URL =
  'https://api.dtryx.com/dtryx/cms/online/contents/theater-cinema-list' +
  '?BrandCd=dtryx&RegionCd=all&ChannelCd=homepage&EngVerYn=N&ImgSize=small' +
  '&WorkGuID=324A2914-AB19-42A3-BDFE-58A08B2DC35D';

const DAISO_RAW = 'https://raw.githubusercontent.com/hmmhmmhm/daiso-mcp/main/src/services/dtryx/';

/** 앞쪽 파일이 있으면 우선합니다. 목록이 JSON 으로 분리되면 그쪽을 읽습니다. */
export const DAISO_FILES = ['cinemas.generated.json', 'location.ts'] as const;

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)';
const TIMEOUT_MS = 30_000;

/** 네트워크 오류에 호스트와 원인 코드(ECONNRESET, UND_ERR_CONNECT_TIMEOUT 등)를 붙입니다. */
export function describeFetchError(url: string, error: unknown): string {
  const host = new URL(url).host;
  const err = error as { name?: string; message?: string; cause?: { code?: string; message?: string } };
  const cause = err?.cause?.code ?? err?.cause?.message ?? err?.name ?? '';
  return `${host} 연결 실패: ${err?.message ?? String(error)}${cause ? ` (${cause})` : ''}`;
}

async function get(url: string): Promise<Response> {
  try {
    return await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json, */*' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    throw new Error(describeFetchError(url, error));
  }
}

interface DtryxRecord {
  BrandCd?: string;
  CinemaCd?: string;
  CinemaNm?: string;
  CinemaNmEng?: string;
  Region?: string;
}

/** 목록 API 응답에서 극장 카탈로그를 만듭니다. 홈페이지 스크립트와 같은 제외 규칙을 씁니다. */
export function parseDtryxList(data: unknown): DtryxCatalog {
  const body = data as { RetCode?: string; Recordset?: DtryxRecord[] };
  if (body?.RetCode !== 'success' || !Array.isArray(body.Recordset) || body.Recordset.length === 0) {
    throw new Error(`디트릭스 목록 응답 이상: RetCode=${body?.RetCode}`);
  }
  const catalog: DtryxCatalog = {};
  for (const r of body.Recordset) {
    const code = r.CinemaCd ?? '';
    if (!code || r.BrandCd === 'dtryx' || code === '000001') continue;
    catalog[code] = {
      brandCode: r.BrandCd ?? '',
      name: r.CinemaNm ?? '',
      nameEng: r.CinemaNmEng ?? '',
      region: r.Region ?? '',
    };
  }
  if (Object.keys(catalog).length < 10) {
    throw new Error(`디트릭스 목록이 비정상적으로 작음: ${Object.keys(catalog).length}곳`);
  }
  return catalog;
}

export async function fetchDtryx(): Promise<DtryxCatalog> {
  const res = await get(DTRYX_LIST_URL);
  if (!res.ok) throw new Error(`디트릭스 목록 HTTP ${res.status}`);
  return parseDtryxList(await res.json());
}

/** daiso-mcp 의 `location.ts` 에서 극장 상수를 읽습니다. */
export function parseDaisoLocationTs(text: string): DaisoCatalog {
  const pattern =
    /brandCode:\s*'([^']+)',\s*cinemaCode:\s*'([^']+)',\s*(?:cinemaName|name):\s*'([^']+)'/g;
  const catalog: DaisoCatalog = {};
  for (const [, brandCode, code, name] of text.matchAll(pattern)) {
    catalog[code] = { brandCode, name };
  }
  return catalog;
}

/** 목록이 JSON 으로 분리된 뒤의 형식을 읽습니다. 배열 또는 `{ cinemas: [...] }` 를 받습니다. */
export function parseDaisoJson(data: unknown): DaisoCatalog {
  const items = Array.isArray(data)
    ? data
    : ((data as { cinemas?: unknown[] })?.cinemas ?? Object.values(data as object));
  const catalog: DaisoCatalog = {};
  for (const item of items as Record<string, string>[]) {
    const code = item?.cinemaCode;
    if (!code) continue;
    catalog[code] = { brandCode: item.brandCode ?? '', name: item.cinemaName ?? item.name ?? '' };
  }
  return catalog;
}

export async function fetchDaiso(): Promise<{ source: string; catalog: DaisoCatalog }> {
  for (const file of DAISO_FILES) {
    const res = await get(DAISO_RAW + file);
    if (!res.ok) continue;
    const catalog = file.endsWith('.json')
      ? parseDaisoJson(await res.json())
      : parseDaisoLocationTs(await res.text());
    if (Object.keys(catalog).length > 0) return { source: file, catalog };
  }
  throw new Error('daiso-mcp 디트릭스 카탈로그를 읽지 못함');
}
