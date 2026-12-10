import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { catalogGap, daisoChanged, diffDtryx, label, normalizeName } from '../src/compare.ts';
import type { DaisoCatalog, DtryxCatalog } from '../src/types.ts';

const momo = { brandCode: 'indieart', name: '아트하우스모모', nameEng: 'arthouse momo', region: 'KR-11' };
const artnine = { brandCode: 'etc', name: '아트나인', nameEng: 'Art 9', region: 'KR-11' };
const hoengseong = { brandCode: 'scinema', name: '횡성시네마 ', nameEng: '', region: 'KR-42' };

describe('diffDtryx', () => {
  it('변경이 없으면 빈 배열', () => {
    assert.deepEqual(diffDtryx({ '000067': momo }, { '000067': { ...momo } }), []);
  });

  it('신규·삭제·필드 변경을 각각 잡는다', () => {
    const before: DtryxCatalog = { '000067': momo, '000999': { ...artnine, name: '폐관' } };
    const after: DtryxCatalog = { '000067': { ...momo, region: 'KR-41' }, '000162': artnine };
    assert.deepEqual(diffDtryx(before, after), [
      '+ 신규: 아트나인 (etc/000162, 서울)',
      '- 삭제: 폐관 (etc/000999, 서울)',
      "~ 변경: 아트하우스모모 (indieart/000067, 경기): region 'KR-11'→'KR-41'",
    ]);
  });
});

describe('catalogGap', () => {
  it('누락·잔존·불일치를 나눈다', () => {
    const dtryx: DtryxCatalog = { '000067': momo, '000162': artnine, '000041': hoengseong };
    const daiso: DaisoCatalog = {
      '000067': { brandCode: 'indieart', name: '아트하우스 모모' },
      '000041': { brandCode: 'etc', name: '횡성시네마' },
      '000086': { brandCode: 'etc', name: '사라진극장' },
    };
    const gap = catalogGap(dtryx, daiso);
    assert.deepEqual(gap.missing, ['아트나인 (etc/000162, 서울)']);
    assert.deepEqual(gap.stale, ['사라진극장 (etc/000086)']);
    // 공백 차이는 불일치가 아니고, 브랜드 차이는 불일치다
    assert.deepEqual(gap.mismatch, ['000041: daiso=etc/횡성시네마 / 디트릭스=scinema/횡성시네마']);
  });
});

describe('daisoChanged', () => {
  const a: DaisoCatalog = { '000067': { brandCode: 'indieart', name: '모모' } };
  it('코드 집합과 원본 파일이 같으면 false', () => {
    assert.equal(daisoChanged(a, 'location.ts', { ...a }, 'location.ts'), false);
  });
  it('원본 파일이 바뀌면 true', () => {
    assert.equal(daisoChanged(a, 'location.ts', a, 'cinemas.generated.json'), true);
  });
  it('극장이 늘면 true', () => {
    assert.equal(daisoChanged(a, 'location.ts', { ...a, '000162': { brandCode: 'etc', name: '아트나인' } }, 'location.ts'), true);
  });
});

describe('표기 보조', () => {
  it('normalizeName 은 공백을 모두 지운다', () => {
    assert.equal(normalizeName(' 씨네아트 리좀 '), '씨네아트리좀');
  });
  it('label 은 끝 공백을 다듬고 모르는 지역 코드는 그대로 둔다', () => {
    assert.equal(label('000041', hoengseong), '횡성시네마 (scinema/000041, 강원)');
    assert.equal(label('1', { ...momo, region: 'KR-99' }), '아트하우스모모 (indieart/1, KR-99)');
  });
});
