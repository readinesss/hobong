import { describe, expect, it } from 'vitest';
import { emptyLife } from '../../src/lib/character/life.ts';
import { exportCompanion } from '../../src/lib/store/companion.ts';
import { emptyWorldLife } from '../../src/world/core/world-life.ts';
import { journeyText } from '../../src/world/save/journey.ts';
import { createTransferBundle, inspectTransferBundle } from '../../src/lib/store/transfer-bundle.ts';

describe('통합 이동 파일', () => {
  const sections = {
    personnel: '{"app":"hobong","schemaVersion":8,"data":{}}',
    companion: exportCompanion(emptyLife(), {}),
    journey: journeyText({ postcards: [], scenery: [], life: emptyWorldLife() }),
  };
  it('구획 원문을 변경하지 않고 왕복하며 임용정보가 없는 경우도 허용한다', () => {
    const raw = createTransferBundle(sections);
    expect(raw).not.toBeNull();
    expect(inspectTransferBundle(raw!)).toEqual(sections);
    const { personnel, ...without } = sections;
    expect(personnel).toBeTruthy();
    expect(inspectTransferBundle(createTransferBundle(without)!)).toEqual(without);
  });
  it('손상 및 미래 통합 형식은 자동 적용하지 않고 거부한다', () => {
    expect(createTransferBundle({ ...sections, journey: '{}' })).toBeNull();
    expect(createTransferBundle({ ...sections, companion: '{}' })).toBeNull();
    expect(inspectTransferBundle(JSON.stringify({ ...sections, format: 'hobong-transfer', version: 2 }))).toBeNull();
  });
});
