# W1 선행 품질 실험 (운영 적용 금지)

WebGL2 대조 실험 ac7e5986 위에서 실험 커밋 fda3c5022ec2f81eac763106f87555996bea8a57, [Actions 47525009308](https://github.com/readinesss/hobong/actions/runs/47525009308). 이 폴더 .txt는 변경한 5파일 원문이며, 기존 spike-r187 재현 작업 트리에 덮어 별도 실험 환경에서만 실행한다. npm ci, npx playwright install --with-deps chromium, npx vite build --config vite.spike.config.mjs, node scripts/world-three-spike.mjs.

| 모드 | 평균 FPS | p95 중앙값(ms) | p95 반복 편차 |
|---|---:|---:|---:|
| 기본 960×540 | 7.81 | 166.7 | 20.05% |
| 480×270 | 15.08 | 83.5 | 19.90% |
| 강화 셰이더 960×540 | 6.77 | 200 | 63.58% |

모두 동일 소프트웨어 렌더링/메시/4 draw/82,812 triangles, 교차 3회씩. 픽셀 수 1/4일 때 FPS 약 1.93배로 픽셀 처리 병목 가설을 지지한다. 단 실제 GPU 및 CI 스케줄링 영향 미분리, 반복 편차 15% 미충족. 강화 후보는 미분 기반 방향광, 수면 색/광택, 고도에 따라 이동하는 타원 그림자를 사용한다. 실제 반사/그림자맵이 아니며 첫 프레임 표본 차이만 검증했다. 성능 악화·시각 검토 미실시로 운영 미적용. 다음 판단은 실기에서 해상도 적응/LOD/프레임 예산부터 검증하고 조명·물·그림자 효과를 각각 분리하여 비용 대비 개선량 측정.

[9회 결과 JSON](../2026-12-05-fda3c5022ec2-quality.json)
