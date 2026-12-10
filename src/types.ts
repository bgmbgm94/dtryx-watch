/** 디트릭스 목록 API 의 극장 한 건 중 감시에 쓰는 필드 */
export interface DtryxCinema {
  brandCode: string;
  name: string;
  nameEng: string;
  /** ISO 3166-2:KR 코드 (예: KR-11) */
  region: string;
}

/** 극장 코드(CinemaCd) → 극장 */
export type DtryxCatalog = Record<string, DtryxCinema>;

/** daiso-mcp 카탈로그의 극장 한 건 */
export interface DaisoCinema {
  brandCode: string;
  name: string;
}

export type DaisoCatalog = Record<string, DaisoCinema>;

export interface WatchState {
  checkedAt: string;
  dtryx: DtryxCatalog;
  daiso: DaisoCatalog;
  /** daiso-mcp 에서 카탈로그를 읽은 파일 이름 */
  daisoSource: string;
}

export interface CatalogGap {
  /** 디트릭스에는 있고 daiso-mcp 에는 없는 극장 */
  missing: string[];
  /** daiso-mcp 에만 남아 있는 극장 (디트릭스에서 빠짐) */
  stale: string[];
  /** 코드는 같지만 브랜드나 이름이 다른 극장 */
  mismatch: string[];
}
