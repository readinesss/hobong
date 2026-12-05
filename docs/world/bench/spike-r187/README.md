# WebGL2 r187 대조 실험 (제품 배포 금지)

기준 제품 2fe7ffeb, 이전 WebGL1 진단 e53fefb, 이번 실험 ac7e5986dc401d1805b03b27385737e57a87ff5e, [Actions 47524611504](https://github.com/readinesss/hobong/actions/runs/47524611504). 이 폴더의 .txt는 실험 소스의 정확한 복사본이다. __를 /로 바꾸고 .txt를 제거해 임시 작업 트리에서만 재현한다. 기존 제품과 실험 workflow를 섞지 않는다.

npm ci → npm install --no-save --package-lock=false --ignore-scripts three@0.187.0 → npx playwright install --with-deps chromium → npx vite build --config vite.spike.config.mjs → node scripts/world-three-spike.mjs. 비교 파일은 offline context에서 HTTP 요청 0으로 실행했다. 제품 CSP 검증 및 라이선스 통합은 별도 필요. GPU 타이머 없이 CPU 동기 구간을 측정했으므로 전체 지연을 GPU 시간으로 간주하지 않는다.

[결과 JSON](../2026-12-05-ac7e5986dc40-webgl2.json).
