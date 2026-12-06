# W0-08 병목 분리 계측 후보

동일 장면에서 `npm run world:bench -- --matrix` 는 full/half × dynamic/static 총 네 조건을 교차 순서로 각 3회 실행한다. 3초 워밍업 후 10초 경로. warmup을 가로지르는 프레임 간격을 버리고 긴 프레임은 그대로 집계한다. 동적 스키닝, 메시 업로드, draw CPU 호출시간을 분리하고 조건별 p95를 비교한다. static은 첫 자세를 고정하여 CPU 스키닝·업로드가 빠지지만 움직이는 캐릭터 그림과 동일하지 않으므로 품질 비교에는 쓰지 않는다. half는 픽셀 수 1/4, 메시 수 동일. CPU 호출시간은 GPU 실행시간이 아니다. CI smoke는 기본 동적 조건 1회만 수행한다. 제품 게임 렌더러·저장·인사정보는 변경하지 않는다. GPU timer·실기·15% 재현성 목표는 아직 검증 필요.

## 제품 후보 2026-12-06

그래픽 품질 auto/low/balanced/high는 월드 실행 세션에만 적용된다. low는 기존 최대 DPR/크기 제한에 0.6배를 곱하며 CSS·충돌 크기는 그대로다. 자동은 활성 렌더 30구간 p90 > 50ms면 low, p90 ≤ 36ms 연속 3구간이면 balanced 복귀. idle·숨김은 측정 창 제외, high는 수동 선택만. high는 수면 추가 광택, 고도에 따라 이동/약화하는 근사 타원 그림자 및 높이 기반 색 조정을 사용한다(실제 반사, 물리 광원, 그림자맵 아님). balanced는 기존 셰이더 기준 유지, low는 잔디 디테일 생략. 실제 GPU/모바일 장치 성능과 시각 품질은 미검증이며 12회 matrix 결과에 따라 재조정할 수 있다.

## 12회 실측 결과

[원본 JSON](2026-12-06-fd96006ddb86-matrix.json), [Actions 47602948434](https://github.com/readinesss/hobong/actions/runs/47602948434), 진단 fd96006. full dynamic 평균 13.61 FPS, half dynamic 23.11, full static 15.57, half static 23.56. 해상도 반감 동적 평균 +69.7%, 동적→정적 full +14.4%. p95 100/66.7/100/66.6ms, spread 33.4%/0.15%/0.10%/0.15%. full dynamic만 15% 반복 기준 실패. CPU skin p95 1.6~2.2ms, upload p95 약 0.2ms. 픽셀 부담을 우선 줄이는 근거지만 GPU 타이머/합성/스케줄러 분리 및 실제 기기 검증은 남는다. 현재 자동 low 0.6배는 제품 후보이며 0.5배 실험과 동일하다고 주장하지 않는다.
