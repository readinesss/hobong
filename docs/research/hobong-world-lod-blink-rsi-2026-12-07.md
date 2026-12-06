# 거리별 식생·캐릭터 표정 RSI

#140 5dc17ad 전체 CI/CodeQL 성공 후 7f35f12 일반 병합. 비교 47715259338 성공. 같은 SW runner 지상 3회 legacy smoke 8.4116/8.5511/8.4709 → 11.7509/11.7105/11.6501 FPS, 평균 8.48→11.70, p95 중앙값 216.7→133.4ms. 후보 40m 동기화 smoke 9.62FPS/p95 116.7ms(별도 조건, 순수 GPU/표시 FPS 아님). PNG 실제 이번 회차 미검토.

기존 LOD 후보 2f163f9 보존 및 확장: 8×8m near/far 정적 메시, 카메라/품질별 거리와 hysteresis, 보수적 frustum culling, 그림자 near prefix 불변. 실제 정점이 보수적 구역 범위 안에 있는지 회귀 추가.

눈 깜빡임은 이전 세계 z 축의 압축 대신 머리 관절 이전 bind 공간에서 위치와 법선을 함께 변환. 연속 closure pulse 및 주민 시차를 추가하고 reduced motion/기존 boolean blink·31관절·저장 형식 유지. 실제 비행 bank 상태에서 눈의 로컬 축 및 비눈 정점 보존 회귀 추가. 실제 화면과 신규 CI 결과 미확인.
