# 호봉월드 구조

목표 구조와, 지금 코드(v0.13)에서 그쪽으로 가는 길을 적는다. 결정의 이유는 [DECISIONS](DECISIONS.md)에 있다.

## 지금 (v0.13)

| 곳 | 하는 일 | 문제 |
|---|---|---|
| `src/screens/home/WorldDialog.svelte` (1,680줄) | 입력·이동·비행·카메라·저장·메뉴·HUD 전부 | 한 파일에 모든 것이 섞여 동시 작업 충돌이 크다 |
| `src/screens/home/WorldThreeScene.svelte` | 3D 장면 호스트. 이름과 달리 three.js가 아니다 | 렌더와 상태가 붙어 있다 |
| `src/lib/game/world-*.ts` (약 25개) | 지도·비행·조이스틱·카메라·리그(31관절)·IK·복셀/메시·직접 작성한 WebGL | 순수 로직과 렌더가 한 폴더에 섞여 있다 |
| `WorldDialog` 를 마운트하는 곳 3개 (App·StatusWindow·LifeDialog) | 같은 창을 세 군데서 연다 | WebKit 간헐 실패의 단서([REVIEW](../REVIEW-2026-12-05.md)) |
| 저장 키 3개 (`world-postcards`·`world-scenery`·`world-life`) | 엽서·풍경·생활 | 어느 백업에도 없다 |
| 빌드 | `hobong.html` 안에 들어 있다 | 업무망 파일 크기 예산(2,048 KiB)과 부딪친다 |

## 목표 구조

```
src/world/
  main.ts              월드 산출물 진입점 (W0-04)
  WorldApp.svelte      겉 화면 껍데기
  core/                순수 시뮬레이션. DOM·WebGL·Svelte 없음 (WD-004)
    state.ts           게임 상태 타입과 초기값
    loop.ts            고정 틱(30Hz) step, 시간 누적, dt 상한, 숨김 시 멈춤
    actions.ts         입력 → 행동(move, look, jump, glide, interact, use, menu…)
    rng.ts             시드 난수(날짜·ID)
    map/               지형 높이·재질·구역·충돌 질의
    systems/           movement, stamina, flight, gather, inventory, npc, quest, weather, time …
  render/              렌더러 어댑터(WD-002). 상태 스냅숏 → 화면
    scene/             지형·물·식생·건물·하늘·조명
    character/         호봉이 리그(기존 31관절·IK 이전)
    post/              톤매핑·안개·블룸·AA
    quality.ts         품질 프리셋·자동 조정
  room/                집 안 (ROOM.md)
    core/              배치 엔진(격자·회전·겹침·되돌리기), 퍼즐 상태 기계
    render/            디오라마 장면
    ui/                꾸미기 서랍
  content/             data/world/*.json 읽기·검증·색인
  save/                hobong.world.v1 스키마·변환·여정 파일 (WD-005)
  appearance/          외형 계약 읽기 (WD-003)
  ui/                  HUD·메뉴·가방·대화·호봉폰 (Svelte)
  audio/               앰비언스·라디오 (src/lib/sound 재사용)
  bench/               성능 하네스 (W0-08)
data/world/            콘텐츠 데이터 (WD-006)
tests/unit/world/      코어·콘텐츠·저장 단위 테스트
tests/e2e/world*.spec.ts
docs/world/            이 문서들
```

**의존 방향**: `ui → render → core`, `room/ui → room/render → room/core → core`. `core` 는 아무것도 가져오지 않는다(`content` 의 타입만 허용). `content`·`save`·`appearance` 는 `core` 와 같은 층이다. 이 방향은 ESLint `no-restricted-imports` 로 막는다(W0-06).

### 프레임 하나의 흐름

```mermaid
flowchart LR
  I[입력: 키보드·터치·게임패드] --> A[actions]
  A --> L[loop: 고정 틱 30Hz]
  L --> S[systems가 state를 바꿈]
  S --> SN[스냅숏]
  SN --> R[render: 보간해 그리기 rAF]
  SN -. 10Hz 이하 .-> U[ui: Svelte 겉 화면]
  S --> SV[save: 바뀐 구획만, 1초 묶음]
```

- 틱은 33.3ms다. 한 프레임에서 따라잡는 틱은 최대 5개이고, 넘치면 버린다(멈칫함이 폭주보다 낫다).
- 탭이 숨으면 루프를 멈춘다. 돌아오면 게임 시계는 실제 시각으로 다시 맞춘다(WD-004, W2-01).
- 저장은 상태 변경을 1초 단위로 묶어 쓴다. 다른 탭이 바꾼 값은 `storage` 이벤트로 받는다. 같은 구획이 충돌하면 최신 값을 지키고 알린다(앱 저장 규칙과 같다).

## 빌드와 산출물 (WD-001)

| 산출물 | 진입점 | 예산 | 검사 |
|---|---|---|---|
| `dist/hobong.html` (업무망·웹 앱) | `index.html` → `src/main.ts` | 2,048 KiB | 기존 `postbuild` (외부 참조·네트워크 API·CSP·호환 API) |
| `dist/hobong-world.html` (월드) | `world.html` → `src/world/main.ts` | 8 MiB에서 시작 | 같은 검사. CSP는 같고, 대상 브라우저 API 목록만 WD-011에 맞춘다 |

- Vite 빌드를 두 번 돌리거나 다중 입력으로 만든다. 각 산출물이 파일 하나가 되게 한다(`vite-plugin-singlefile`). 방법은 W0-04에서 고른다.
- 동적 `import()`·Worker·`fetch` 는 월드에서도 금지다. WASM이 필요하면 결정을 먼저 더한다.
- Pages 배포는 두 파일을 함께 올린다(`index.html`, `world.html`).

## 콘텐츠 데이터 (WD-006)

```jsonc
// data/world/items.json (예시 형식. 실제 스키마는 W0-09에서 정한다)
{
  "schema": 1,
  "items": [
    {
      "id": "fish.silver-minnow",    // 종류.이름, 소문자·하이픈
      "kind": "fish",
      "name": "은빛 피라미",
      "blurb": "아침 강가에서 반짝여요.",
      "sell": 40,
      "spawn": { "where": ["river"], "season": ["spring", "summer"], "hours": [5, 10], "weather": ["any"], "weight": 6 }
    }
  ]
}
```

- 모든 ID는 `종류.이름` 형식이고 전역에서 하나뿐이다. 다른 데이터의 참조(레시피 재료, 부탁 보상 등)는 검증 테스트가 확인한다.
- 문구는 해요체이고 줄바꿈 없이 40자 이하다(설명은 80자 이하).

## 저장 (WD-005)

```jsonc
// localStorage: hobong.world.v1
{
  "app": "hobong-world",
  "schemaVersion": 1,
  "updatedAt": "2026-12-05T10:00:00.000Z",
  "data": {
    "player": { "at": [x, y, z], "heading": 0 },
    "postcards": [], "scenery": [], "life": {},
    "bag": { "slots": 20, "items": [] },
    "wallet": { "feathers": 0 },
    "rooms": {}, "town": {}, "neighbors": {}, "quests": {},
    "settings": { "quality": "auto", "invertY": false, "holdToRun": true }
  }
}
```

- 구획마다 독립 검증한다. 한 구획이 깨져도 나머지는 산다. 깨진 원문은 `hobong.world.corrupt` 에 보존한다.
- 여정 파일은 위 객체를 그대로 담는다. 불러오기는 미리보기 → 확인 → 덮어쓰기 → 되돌리기 순서다.

## 성능 예산

연구(#70)의 관문을 기준으로 시작한다. W0-08 하네스로 재고, W6-03 실기 측정 뒤에 고친다(WD-008).

| 항목 | 기준 PC (내장 GPU, 1080p, 기본 프리셋) | 중급 휴대폰 (기본 프리셋) |
|---|---|---|
| 프레임 | 60Hz: 프레임 간격 p95 ≤ 19ms, 33.4ms 넘는 프레임 ≤ 1% | 30Hz: p95 ≤ 36ms, 50ms 넘는 프레임 ≤ 1% |
| 그리기 호출 | ≤ 300 | ≤ 150 |
| 삼각형 | ≤ 1.5M | ≤ 500k |
| GPU 메모리(추정) | ≤ 128 MiB | ≤ 64 MiB |
| 첫 조작까지 | file://에서 ≤ 6초 | ≤ 8초 |
| 파일 크기 | `hobong-world.html` ≤ 8 MiB (같음) | |

- 기준 장면은 [ART 기준 장면](ART.md#기준-장면) 6개다. 하네스의 카메라 경로는 고정이다.
- CI의 소프트웨어 GPU 숫자는 기능 확인에만 쓴다. 성능 판정은 실기에서 한다.

## 테스트

| 층 | 무엇을 | 어떻게 |
|---|---|---|
| core·room/core | 이동·충돌·스태미나·채집 확률·배치 규칙·퍼즐 상태·저장 변환 | vitest, 시드·시각 고정, DOM 없음 |
| content | 데이터 스키마·참조·문구 | vitest가 `data/world/*.json` 전체를 검사 |
| e2e | 입장·이동·저장 왕복·방 꾸미기·접근성 흐름 | Playwright, 월드 산출물을 file://로 연다. 가짜 시계(`page.clock`) |
| 외부 요청 0건 | 월드 파일도 문서 자신 말고는 요청하지 않는다 | `offline.spec.ts` 를 월드 파일에도 적용(W0-04) |
| 성능 | 기준 장면의 프레임 간격 | `?bench` 하네스(W0-08), 결과 JSON을 `docs/world/bench/` 에 |
| 그림 | 기준 장면 6개 | 사람이 비교. 엔진마다 픽셀이 달라 자동 비교는 하지 않는다 |

## 지금 코드를 어디로 옮기나 (W0-06에서)

| 지금 | 목표 |
|---|---|
| `lib/game/world.ts` (지도·장소) | `world/core/map/` |
| `world-flight.ts`·`world-analog.ts`·`world-controls.ts`·`world-camera.ts` | `world/core/systems/` (flight·movement)·`core/actions.ts`·`render/camera` |
| `world-life.ts`·`world-scenery.ts`·엽서(`world.ts` 일부) | `world/save/` + `core/systems/life` |
| `world-resident.ts` | `core/systems/npc` |
| `world-bird-rig.ts`·`world-leg-ik.ts`·`world-rig-props.ts` | `render/character/` (관절 수학은 그대로) |
| `world-webgl.ts`·`world-mesh.ts`·`world-voxel.ts`·`world-landscape.ts`·`world-nature.ts`·`world-architecture.ts`·`world-room.ts` | `render/scene/`. W1-01에서 WD-002 렌더러로 갈아탄다 |
| `WorldDialog.svelte` | `world/WorldApp.svelte` + `world/ui/*` 로 쪼갠다 |
| `WorldFishing.svelte` | `core/systems/gather` + `ui/` (W2-03) |
| `world-ambience.ts` | `audio/` (W1-13) |

옮기는 과제(W0-06)는 동작을 바꾸지 않는다. 바꾸는 과제와 섞지 않는다.
