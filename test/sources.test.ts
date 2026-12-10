import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { describeFetchError, parseDaisoJson, parseDaisoLocationTs, parseDtryxList } from '../src/sources.ts';

describe('describeFetchError', () => {
  it('호스트와 원인 코드를 붙인다', () => {
    const error = new TypeError('fetch failed', { cause: { code: 'ECONNRESET' } });
    assert.equal(
      describeFetchError('https://api.dtryx.com/x?y=1', error),
      'api.dtryx.com 연결 실패: fetch failed (ECONNRESET)',
    );
  });
  it('원인이 없으면 오류 이름을 쓴다', () => {
    const error = Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' });
    assert.equal(
      describeFetchError('https://raw.githubusercontent.com/a', error),
      'raw.githubusercontent.com 연결 실패: The operation was aborted due to timeout (TimeoutError)',
    );
  });
});

function record(code: string, brand = 'etc') {
  return { BrandCd: brand, CinemaCd: code, CinemaNm: `극장${code}`, CinemaNmEng: '', Region: 'KR-11' };
}

describe('parseDtryxList', () => {
  const rows = Array.from({ length: 12 }, (_, i) => record(String(100 + i).padStart(6, '0')));

  it('필요한 필드만 남기고 홈페이지와 같은 제외 규칙을 적용한다', () => {
    const catalog = parseDtryxList({
      RetCode: 'success',
      RequestHttpHeader: { Authorization: '저장하면 안 되는 값' },
      Recordset: [...rows, record('000001'), record('000200', 'dtryx')],
    });
    assert.equal(Object.keys(catalog).length, 12);
    assert.deepEqual(catalog['000100'], { brandCode: 'etc', name: '극장000100', nameEng: '', region: 'KR-11' });
    assert.ok(!('000001' in catalog));
    assert.ok(!('000200' in catalog));
    assert.ok(!JSON.stringify(catalog).includes('Authorization'));
  });

  it('실패 응답이나 너무 작은 목록은 오류로 본다', () => {
    assert.throws(() => parseDtryxList({ RetCode: 'fail', Recordset: rows }), /RetCode=fail/);
    assert.throws(() => parseDtryxList({ RetCode: 'success', Recordset: [] }), /응답 이상/);
    assert.throws(() => parseDtryxList({ RetCode: 'success', Recordset: rows.slice(0, 3) }), /비정상적으로 작음/);
  });
});

describe('parseDaisoLocationTs', () => {
  it('location.ts 의 극장 상수를 읽는다', () => {
    const text = `
      {
        brandCode: 'indieart',
        cinemaCode: '000067',
        cinemaName: '아트하우스모모',
        region: '서울',
      },
      {
        brandCode: 'spacedog',
        cinemaCode: '000072',
        name: '라이카시네마',
      },`;
    assert.deepEqual(parseDaisoLocationTs(text), {
      '000067': { brandCode: 'indieart', name: '아트하우스모모' },
      '000072': { brandCode: 'spacedog', name: '라이카시네마' },
    });
  });
});

describe('parseDaisoJson', () => {
  const items = [
    { brandCode: 'etc', cinemaCode: '000162', cinemaName: '아트나인' },
    { brandCode: 'cinecube', cinemaCode: '000003', name: '씨네큐브광화문' },
    { brandCode: 'etc' },
  ];
  const expected = {
    '000162': { brandCode: 'etc', name: '아트나인' },
    '000003': { brandCode: 'cinecube', name: '씨네큐브광화문' },
  };

  it('배열 형식을 읽는다', () => {
    assert.deepEqual(parseDaisoJson(items), expected);
  });
  it('{ cinemas } 형식을 읽는다', () => {
    assert.deepEqual(parseDaisoJson({ cinemas: items }), expected);
  });
});
