# 호봉 생태계 독립 배포·디자인·상호운용성 연구 v0.8 (PLAN AN)

2026-12-04 KST · #52 · RSI4 기획 전용. 기준 #73 f5a4994d 및 운영 9dbb64fd. v0.2~v0.7, v0.5 외형 계약 및 기존 Core 기능 보존. 범용 공개 원칙만 기록, 다른 제품 비공개 설계/명칭/데이터 미포함. 구현·자산·의존성·배포 변경 없음.

## 1. 반증과 경계

| 가설 | 실패 사례 | 결정 |
| --- | --- | --- |
| 통일 디자인=동일 UI | 공직 계산과 3D 탐험의 목적이 다름 | 의미·접근성만 공유, 제품별 레이아웃/미술 |
| 외형 동일=동일 캐릭터 전체 데이터 | 실제 계급/권한/업적 추적 및 저장 충돌 | 외형 스냅샷만, 제품별 상태 |
| 통합 알 포맷 | 인사 백업을 월드에서 읽음 | 기억/여행(동반자 별칭)/여정 구분, 교차 import 거절 |
| 공통 자산 업데이트=동시 배포 | 구버전/오프라인 사용 불가 | 버전 고정·독립 릴리스·미지원 안전 거절 |
| 편리한 자동 연결 | 망 경계, 공용 계정·origin 침해 | 승인된 수동 파일만, 직접 공용 외형 선택 대안 |

호봉 Core의 인사·규정·연가·백업은 로컬 정본, World의 가상 좌표/수집/사진은 별도 정본. 디자인 설정은 제품별, 외형 JSON에 theme/role/request/permissions/seed/실제 업적/계정 키를 추가하지 않는다. World에서 직접 조작 우선, 자율 행동은 휴식 모드에만, 다른 제품의 업무 상태나 인사 정보를 이용해 게임 진행/보상 없음. 실제 정본을 복사하거나 합치지 않는다. v8 backup/schema migration/undo, 단일 HTML·금지 API·CSP 유지. World는 별도 HTTPS origin 정적 싱글플레이, 자산 GET만, 게임 API/자동 업로드/실시간 서버 없음. 내부망 World는 별도 기관 승인·독립 artifact·실기 후속. 동일 github.io 경로, file:// 격리 보장 아님.

## 2. 공통 디자인 계약 후보

DTCG 2025.10 stable Community Group format/resolver를 의미 기반 token의 참고로 사용(W3C Recommendation 아님). 처음에는 문서와 작은 정적 값 표만, 공통 npm 패키지/외부 CDN/실시간 테마 서버/공용 런타임 금지. UI semantic: surface, text, secondary text, action, success, warning, error, focus/border. 게임의 경관/호봉 색/알껍질은 별도 art palette. 상태는 아이콘+텍스트, 사용자 선택 dark/light/high-contrast, OS reduced motion, 무음 기본, 키보드/터치와 정적 대안. 버튼의 의미(확인/취소/되돌리기/보안 경고), 정확한 근거/미확인 구분은 통일. '알 낳기'는 파일 종류·포함정보·실제 다운로드 확인 문구를 숨기지 않음. 실제 Core의 기존 제품별 디자인/단축키·저장 키는 변경하지 않는다.

합성 후보 대비 계산(실제 앱 팔레트 아님): light background #F8FAFC, foreground #17212B=15.573:1, muted #526274=5.977, action #245E64=7.018, success #246447=6.715, warning #805100=6.485, danger #9A3038=7.033, required border #788696=3.553. dark background #151E27, fg #F2F5F7=15.382, muted #A9B7C5=8.234, action #80D0CB=9.466, success #89C8A3=8.705, warning #F1C174=10.121, danger #FFA7A9=9.105, border #7E8B9A=4.849. 12 text pairs≥4.5, 2 required border pairs≥3, 14/14. negative #AAB3BC on light=2.031, fails text. 계산식 sRGB linearization(≤0.04045 /12.92 else ((c+.055)/1.055)^2.4), L=.2126R+.7152G+.0722B, ratio=(Lmax+.05)/(Lmin+.05). 실제 배경/hover/disabled/alpha/gradient/overlay/포커스/한글 크기·화면낭독 미검증. World HUD는 불투명/반투명 대비를 실제 최악 배경으로 시험, 장식 경관은 텍스트에 의미를 의존하지 않음. WCAG 2.2 적합성 주장 아님.

## 3. 알 호환 및 독립 릴리스

v0.5의 format, version=1, starter-v1, 네 enum 필드·8KiB strict JSON 그대로. 360개 후보 공용 외형은 누구나 선택, 로컬 실제 호봉 기반 소품과 별개. 알려진 catalog만 검증 후 미리보기→확인→원자적 적용→undo. v2/future/잘못된 카탈로그를 조용히 낮추거나 추측하지 않고 안전 거절, 원본 파일·현재 외형 유지. 하위 호환은 실제 golden fixture 통과 및 명시 migration/역호환 문서 필요. 저장 schema/app release/appearance catalog/design token version은 분리. patch의 theme/asset manifest는 외형 enum과 별개; 신규 season이 필수 외형을 없애지 않음. 같은 알 반복 적용으로 원장/보상 변화 0. 외형 변화나 패치로 사용자의 공직 기록·원본 backup·실제 권한 수정 금지.

정적 릴리스: 버전 고정 asset manifest, 동일 release HTML/JS/asset 일관성, 캐시 혼합/누락 시 기능 중단 및 이전 호환 버전 안내, 저장 migration은 원본 snapshot 검증·원자적 commit·되돌리기. 취약한 이전 앱으로 자동 downgrade 금지. hash는 변조 감지, 신뢰 출처 및 서명 별도. 공통 디자인 파일을 런타임 원격 로드하지 않음. 공동체 패치에는 검수된 게임 테마만, 실제 개인 업적/사진/알 파일/자동 집계 금지. 작업 기간 놓쳐도 플레이 가능. 월 4h 운영 목표와 분기/소량 템플릿 대안 유지. 라이선스 #9 미결, 다른 제품으로 원본 자산 복제/공통 라이선스 결정 전 사용자 승인.

## 4. 검증 및 기술 부채

- P0: 기존 Core 보안/백업 회귀 및 독립, 실제 World P1 엔진 비교·3분/활공·실기. v0.3 성능 30/60fps 및 로딩 목표 유지. 앱 간 연동 때문에 Core에 3D 엔진 포함 금지.
- P1: raw parser 중복 키/Unicode/bytes/버전/교차 import, 동일 외형 정면/측면/후면과 슬롯, 현재 외형 롤백; 360+86 기존 합성 검증은 production parser 증거 아님. 스냅샷 import/preview의 취소 후 stale 결과가 현재 선택을 바꾸지 않는지 검증. request sequence/현재 대상/권한/취소/만료/한 번 소비, render 직전 재확인; 쓰기/저장에는 별도 원자적 승인·Undo, 자동 재시도 금지.
- P1: 혼합 배포 매트릭스 old/new/unknown, asset 빠짐/구 cache/오프라인/저장 실패, current data 손실 0; 호환 안 될 때 기존 독립 기능 계속.
- P2: 디자인 후보 대비 실제 UI, 한글 글꼴/DPI/고대비/키보드/모션, 게임 HUD 최악 배경. 제품별 실제 성능 측정 전 공통 UI 패키지 금지.
- P2: 기관 승인·상표·라이선스·개인정보·자산 공급망·사용자 실험, 정적 패치 운영 시간과 실제 반응. 기존 업무망 정책 불허하면 독립 플레이.

참고: DTCG https://www.designtokens.org/TR/2025.10/ ; WCAG 2.2 https://www.w3.org/TR/wcag/ ; MDN AbortController https://developer.mozilla.org/en-US/docs/Web/API/AbortController (취소만으로 이미 완료된 결과/렌더 경쟁 해결 보장 아님); NIST SSDF https://csrc.nist.gov/pubs/sp/800/218/final ; 1.2 https://csrc.nist.gov/pubs/sp/800/218/r1/ipd (2025-12-17 초안, 최종판 아님). 2026-12-04 공식 자료 확인, 합성 대비 계산만. 실제 UI/파일 파서/배포/서명/기관/사용자/3D 시험 미수행. 계획 문서만 변경.
