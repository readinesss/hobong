# W0-03 대조 실험 원본 (배포 금지)

기준 제품 커밋 `2fe7ffeb2d9259c39ce8c3dea85d28f1ca8e5166`, 실험 커밋 `e53fefbdb99d287319946b2b776ef1a9f9bc9be5`, Actions [47516926522](https://github.com/readinesss/hobong/actions/runs/47516926522).

이 디렉터리의 .txt 는 실험 브랜치 파일의 정확한 보존본이다. 파일 이름의 `__` 를 / 로 바꾸고 .txt 를 제거해 **별도 임시 작업 트리**에 복원한다. .github/workflows/ci.yml 은 진단 전용이므로 운영에 병합하지 않는다. `npm ci` 후 `npm install --no-save --package-lock=false --ignore-scripts three@0.160.1`, `npx playwright install --with-deps chromium`, `npx vite build --config vite.spike.config.mjs`, `node scripts/world-three-spike.mjs`. 외부 요청 0 검사는 실험 파일을 오프라인 컨텍스트에서 실행했을 때 확인한 것이다. 정식 postbuild/CSP 및 최신 Three.js 적합성 검증과 동일하지 않다.

실험은 같은 WebGL1 맥락, 셰이더, 메시, 화면 크기, 카메라로 각 3회 교차 실행했다. 정식 라이브러리 도입은 하지 않았다. 결과는 [JSON](../2026-12-05-e53fefbdb99d-three.json). 다음 실험은 GPU 기기에서 반복하고, 동일 WebGL2 조건 및 기능 구현 비용을 비교한다. 현재 운영 렌더러 유지.
