import { describe, expect, it } from 'vitest';
import { emptyLife } from '../../src/lib/character/life.ts';
import { exportCompanion, inspectCompanion } from '../../src/lib/store/companion.ts';
import { emptyWorldLife } from '../../src/world/core/world-life.ts';
import { journeyText, parseJourney } from '../../src/world/save/journey.ts';
import {
  createTransferBundle,
  inspectTransferBundle,
  lockTransferBundle,
  openTransferBundle,
} from '../../src/lib/store/transfer-bundle.ts';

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
  it('실제 WebCrypto로 암호화 왕복하고 틀린 암호와 변조를 거부한다', async () => {
    const raw = createTransferBundle(sections)!;
    const locked = await lockTransferBundle(raw, 'hobong-transfer-test');
    expect(locked).not.toBeNull();
    expect(locked).not.toContain('schemaVersion');
    expect(await openTransferBundle(locked!, 'hobong-transfer-test')).toEqual(sections);
    expect(await openTransferBundle(locked!, 'wrong-password')).toBeNull();
    const outer = JSON.parse(locked!);
    const inner = JSON.parse(outer.encrypted);
    inner.data = (inner.data[0] === 'A' ? 'B' : 'A') + inner.data.slice(1);
    outer.encrypted = JSON.stringify(inner);
    expect(await openTransferBundle(JSON.stringify(outer), 'hobong-transfer-test')).toBeNull();
    expect(await lockTransferBundle(raw, 'short')).toBeNull();
  });

  it('겉봉의 중복 키를 거부하고 이스케이프된 구획 원문은 그대로 보존한다', () => {
    const original = {
      ...sections,
      personnel: JSON.stringify({
        app: 'hobong',
        schemaVersion: 8,
        data: { note: '문자열 속 "version": 2 와 \\ 경로' },
      }),
    };
    const raw = createTransferBundle(original)!;
    expect(inspectTransferBundle(raw)).toEqual(original);
    expect(inspectTransferBundle('{"version":2,' + raw.slice(1))).toBeNull();
    expect(inspectTransferBundle('{"companion":"{}",' + raw.slice(1))).toBeNull();
    expect(inspectTransferBundle('{"\\u0076ersion":2,' + raw.slice(1))).toBeNull();
  });

  it('BOM이 붙은 인사 구획도 원문을 바꾸지 않고 이동한다', async () => {
    const original = { ...sections, personnel: '\uFEFF' + sections.personnel };
    const raw = createTransferBundle(original);
    expect(raw).not.toBeNull();
    expect(inspectTransferBundle(raw!)).toEqual(original);
    const password = 'hobong-transfer-test';
    const locked = await lockTransferBundle(raw!, password);
    expect(locked).not.toBeNull();
    expect(await openTransferBundle(locked!, password)).toEqual(original);
    expect(createTransferBundle({ ...sections, personnel: '\uFEFF{}' })).toBeNull();
  });

  it('암호 파일의 중복 겉봉 키는 암호가 맞아도 거부한다', async () => {
    const raw = createTransferBundle(sections)!;
    const password = 'hobong-transfer-test';
    const locked = (await lockTransferBundle(raw, password))!;
    expect(await openTransferBundle(locked, password)).toEqual(sections);
    expect(
      await openTransferBundle('{"encrypted":"invalid",' + locked.slice(1), password),
    ).toBeNull();
  });

  it('BOM이 붙은 동반자 및 월드 여정 파일을 원본과 동일하게 읽는다', () => {
    expect(inspectCompanion('\uFEFF' + sections.companion)).toEqual(
      inspectCompanion(sections.companion),
    );
    expect(parseJourney('\uFEFF' + sections.journey)).toEqual(parseJourney(sections.journey));
    expect(parseJourney('\uFEFF{"format":"hobong-journey","version":2}')).toBeNull();
  });

  it('손상 및 미래 통합 형식은 자동 적용하지 않고 거부한다', () => {
    expect(createTransferBundle({ ...sections, journey: '{}' })).toBeNull();
    expect(createTransferBundle({ ...sections, companion: '{}' })).toBeNull();
    expect(
      inspectTransferBundle(JSON.stringify({ ...sections, format: 'hobong-transfer', version: 2 })),
    ).toBeNull();
  });
});
