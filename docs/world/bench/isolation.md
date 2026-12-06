# W0-08 병목 분리 계측 후보

동일 장면에서 `npm run world:bench -- --matrix` 는 full/half × dynamic/static 총 네 조건을 교차 순서로 각 3회 실행한다. 3초 워밍업 후 10초 경로. warmup을 가로지르는 프레임 간격을 버리고 긴 프레임은 그대로 집계한다. 동적 스키닝, 메시 업로드, draw CPU 호출시간을 분리하고 조건별 p95를 비교한다. static은 첫 자세를 고정하여 CPU 스키닝·업로드가 빠지지만 움직이는 캐릭터 그림과 동일하지 않으므로 품질 비교에는 쓰지 않는다. half는 픽셀 수 1/4, 메시 수 동일. CPU 호출시간은 GPU 실행시간이 아니다. CI smoke는 기본 동적 조건 1회만 수행한다. 제품 게임 렌더러·저장·인사정보는 변경하지 않는다. GPU timer·실기·15% 재현성 목표는 아직 검증 필요.

## 제품 후보 2026-12-06

그래픽 품질 auto/low/balanced/high는 월드 실행 세션에만 적용된다. low는 기존 최대 DPR/크기 제한에 0.6배를 곱하며 CSS·충돌 크기는 그대로다. 자동은 활성 렌더 30구간 p90 > 50ms면 low, p90 ≤ 36ms 연속 3구간이면 balanced 복귀. idle·숨김은 측정 창 제외, high는 수동 선택만. high는 수면 추가 광택, 고도에 따라 이동/약화하는 근사 타원 그림자 및 높이 기반 색 조정을 사용한다(실제 반사, 물리 광원, 그림자맵 아님). balanced는 기존 셰이더 기준 유지, low는 잔디 디테일 생략. 실제 GPU/모바일 장치 성능과 시각 품질은 미검증이며 12회 matrix 결과에 따라 재조정할 수 있다.

## 12회 실측 결과

[원본 JSON](2026-12-06-fd96006ddb86-matrix.json), [Actions 47602948434](https://github.com/readinesss/hobong/actions/runs/47602948434), 진단 fd96006. full dynamic 평균 13.61 FPS, half dynamic 23.11, full static 15.57, half static 23.56. 해상도 반감 동적 평균 +69.7%, 동적→정적 full +14.4%. p95 100/66.7/100/66.6ms, spread 33.4%/0.15%/0.10%/0.15%. full dynamic만 15% 반복 기준 실패. CPU skin p95 1.6~2.2ms, upload p95 약 0.2ms. 픽셀 부담을 우선 줄이는 근거지만 GPU 타이머/합성/스케줄러 분리 및 실제 기기 검증은 남는다. 현재 자동 low 0.6배는 제품 후보이며 0.5배 실험과 동일하다고 주장하지 않는다.

## 제품 정책·셰이더 비교 (2026-12-06)

[원본 JSON](2026-12-06-c40fb3ea930a-quality.json), [Actions 47603695635](https://github.com/readinesss/hobong/actions/runs/47603695635). 세 번씩, 동일 경로/4 draw/82812 triangles/동적 포즈. 평균 balanced 11.93, low 20.66, high 12.47, auto 16.52 FPS. p95 중앙값 116.7/66.7/116.7/83.4ms. 모든 조건 p95 반복 편차 사실상 0%; 동일 p95는 프레임 간격 양자화 영향도 있다. auto는 5.1165~5.1499s에 low 전환, 측정 중 balanced 38~39프레임, low 127프레임. low는 60% 축척, 이전 50% 실험과 구분. high가 balanced보다 약간 높아도 시각 품질 또는 성능 우위로 해석하지 않는다. 실제 장치 GPU·실제 UI 미검증.

개선 후보: 최근 12개 활성 간격 중 9개 >50ms면 즉시 하향, 기존 30개 p90 하향 및 90개 연속 양호 회복 유지. 전환 시 과거 샘플 폐기. 단발성 지연은 하향하지 않는다. 새 정책은 후속 동일 조건 실측으로 검증해야 한다.

## 조기 품질 전환 재측정

[원본 JSON](2026-12-06-3d41a86b9d15-quality.json), [Actions 47611411045](https://github.com/readinesss/hobong/actions/runs/47611411045). 세 번씩 12회 완료. auto 전환 4.5331~4.6665초(이전 5.1165~5.1499초), auto p95 83.4ms, 평균 15.79 FPS. balanced 11.28/low 18.70/high 11.69 FPS. p95 반복 편차 balanced 12.45%, 나머지 0~0.08%, 모두 15% 이내. 비교 실행 간 절대 FPS는 하락했으므로 전환 시간 외 성능 향상을 단정하지 않는다.

운영 77f1ede의 CI 47613412105 및 CodeQL 47613412089 성공, Pages 47614668481 배포 성공. 실제 공개 HTTP 결과물 SHA-256 일치, Desktop Chrome 및 iPhone 13 Chromium 에뮬레이션에서 시작 화면, 월드 메뉴, 품질 변경, 꾸미기 저장·재실행과 페이지 오류 0건 확인([live smoke](https://github.com/readinesss/hobong/actions/runs/47614937836)). 물리적 기기 아님.

후속 시각 보간: 기존 80ms 상한이 10fps에서 실제 시간보다 느린 카메라/이동 보간을 일으킨다. 150ms 상한 및 숨김 초기화, 최소 16ms 강제 제거. 순수 render/motion 모듈 분리, 교감 진폭이 0인 첫 프레임에도 애니메이션 예약. 물리 위치·저장 데이터는 불변. 발 IK 자체는 기존 80ms 상한 유지, 실기 화면 확인 필요.
