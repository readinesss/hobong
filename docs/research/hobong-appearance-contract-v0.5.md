# 호봉 캐릭터 외형 교환 계약 제안 v0.5 (PLAN AK 보조 기록)

2026-12-04 · 기획 RSI, #52 · v0.4(b73b3006) 보존. 독립 웹앱, 오프라인 관리 도구, 선택형 데스크톱 동반자 사이의 범용 계약이다. 다른 프로젝트의 비공개 자료나 설계는 포함하지 않는다. 정식 구현/배포/라이선스 변경 없음.

## 1. 반증과 결정

- 하나의 런타임/DB/프로필은 재사용 편의보다 장애 전파, 자원 및 개인정보 혼합 위험이 크다. 공통화 대상은 선언형 캐릭터 외형의 작은 교집합과 자산 의미(피벗, 색상, 장식 슬롯)뿐이다. 별도 데이터와 독립 실행 유지.
- v0.4 여행/여정/기억의 알을 유지한다. 데스크톱 동반자용 '동반자의 알'은 사용자 화면의 별칭으로만 제안; 여행의 알과 동일 appearance 파일 규격, 별도 스키마나 수신 앱 식별자 추가 금지. 이름 혼란 시험 필요. 원래 호봉 백업과 월드 저장은 각 제품 전용이다.
- 1개의 실제 캐릭터 ID를 모든 제품에 공유하면 식별/추적 단서가 된다. 동일 외형을 사용자 스스로 선택하여 적용하는 정체성 연속성만 제공. 이름/UUID/기기 ID/날짜/계정/인사 수치/업적/토큰/실제 작업 데이터를 포함하지 않는다.
- 개인 외형은 로컬에서 성장과 연결 가능; 외부용 공용 카탈로그는 누구나 선택 가능. 실제 호봉·직급·직렬별 해금 조건, 소품·훈장, 희귀한 업적의 획득 증빙을 밖으로 옮기지 않는다. 장식은 권리 증서/재산이 아니다. 공개 패치 참여도 별도의 가상 콘텐츠 제안이며 개인 외형/알 파일 수집 금지.
- 단일 공개 카탈로그가 변하더라도 호봉의 규정 데이터, Core 저장 형식, 월드 진행 형식은 독립. 기존 호봉 v8 백업/migrate/undo, 업무망 single HTML·CSP, 외부 요청 0건 불변. 라이선스 #9 미해결: 호봉 코드·도트 등 복제/재배포 권리와 브랜드 허가를 소유자가 정하기 전 외부 제품에 소스/자산을 복사하거나 공개 라이선스를 확정하지 않는다. 개념 계약과 합성 enum만 제안.

## 2. 단일 외형 교환 규격 (후보, 코드 아님)

파일명 hobong-egg-v1.json, UTF-8 JSON (BOM 지원 여부 추후 공통 결정, 첫 규격에서는 금지), 최대 8192 raw bytes. 단일 객체, 깊이 제한 2개 객체 레벨, 정확히 아래 키. JSON Schema Draft 2020-12의 additionalProperties:false + required + const/enum을 구조에 적용할 후보. JSON Schema만으로 원시 중복 키·바이트 제한은 보장하지 못한다.

```json
{
  "format": "hobong-appearance",
  "version": 1,
  "catalog": "starter-v1",
  "appearance": {
    "form": "chick",
    "color": "sun",
    "pattern": "plain",
    "charm": "none"
  }
}
```

| 필드 | 합성 카탈로그 값 (실제 디자인 승인 전) |
| --- | --- |
| form | chick, bird, fledgling |
| color | sun, moss, sky, plum, cream, slate |
| pattern | plain, stripe, dot, wave, star |
| charm | none, ribbon, leaf, scarf |

360개 가능한 조합(3×6×5×4), 전부 공용 선택지. 엔진은 공통 카탈로그의 의미만 해석하며 기존 실제 직급→form 매핑을 재사용하지 않는다. 호봉의 껍질/외형/장식 렌더 차이는 미리보기로 설명한다. 알 껍질은 외형 enum으로부터 결정적으로 표현하며 파일에 별도 임의 데이터/시드 없음. 실제 외형 공유는 사용자 선택이며 360 조합 자체가 최대 log2(360)≈8.49bit의 식별 단서가 될 수 있으므로 공개 커뮤니티 개인 식별자/고정 조합은 사용하지 않는다. 동일 외형은 신원 증명 아님.

원시 크기/strict UTF-8/깊이/중복 키(escape 후 키 동일성 포함)/트레일링 데이터 사전 확인→JSON 값 검증(정수 1; 언어별 숫자 표기 차이는 수치 의미 기준으로 일치)→known catalog & enum→새 DTO 재구성(원본 복사·spread 금지)→렌더 미리보기→사용자 적용. 알 수 없는 버전/카탈로그/키/중첩/값은 안전 거절, 기존 외형과 원본 파일 유지. MIME/확장자/hash/사용자 서명 표시만으로 신뢰하지 않는다. 자유 문자열, 이름, URL, 경로, 색상 임의값, SVG/PNG/GLB/zip/스크립트, 권한·명령·보상, 사진/업적 ID/날짜/원본 백업/WCP 성격의 파일은 거절. 파일 자체가 데이터이며 실행 가능 자산을 포함하지 않는다. 구조 검증 전 앱 상태/로그에 원문 출력 금지. 인사정보 포함 파일은 수신 앱의 parser에 넘기지 않는다. JSON parsing 단계의 중복 키/깊이/bytes 한계는 생산용 구현 전 교차 검증.

동일 여행 알/동반자 알 반복 가져오기는 같은 외형의 명시적 대입, 보상·업적·토큰·업무 명령·계정 생성 없음. 원자적 변경 및 이전 외형 되돌리기, 파일 무결성/손상은 로컬 확인. 정본은 사용자가 선택한 각 제품의 데이터; 알은 snapshot, 자동 양방향 merge/동기화 없음. 임의 자산/미래 카탈로그는 기본 외형으로 조용히 덮지 않고 중단 및 별도 기본 외형 선택 제공. 사용자 간 공유·기기 이동은 각 기관의 허용 범위 내에서만.

## 3. 표시 및 엔진 분리

공통 규약 후보: front 기준, up축과 단위는 카탈로그 manifest로 명시, 의미 슬롯 body/crest/wing/foot/charm 및 neutral pose, 색상 이름→sRGB 팔레트; 2D sprite와 3D voxel/GLB는 동일 외형의 각 제품 표현. 걷기/앉기/휴식/인사/기쁨은 공통 의미 enum 후보이나 실행 행동·업무 사건·애니메이션 코드는 교환 파일에 넣지 않음. World 활공은 World 전용. 기존 voxel mesh의 좌표/winding/cg 팔레트와 피벗/비행 리깅은 실제 비교 전 미확정. 별도 프로젝트의 자산 배포 권리 확인 필수. 새 공통 런타임 라이브러리/서비스를 만들지 않는다. 규격 문서부터, 필요 시 각 언어 독립 검증기와 동일 golden fixtures.

Core: 기존 hobong.html single HTML·CSP·금지 API 검사 유지; 월드 자산과 엔진 포함 0. World: 별도 HTTPS origin 정적 싱글플레이, 별도 save/앨범, 정적 파일 GET만(최초 다운로드 존재), 계정/업로드/게임 서버 없음. 별도 데스크톱 렌더는 소형 2D·선택 기능, WebGL/3D/LLM 상주 금지. 업무망용 월드 패키지는 별도 승인/실측 후에만. file:// localStorage는 격리 보장 아님; 같은 github.io의 다른 경로도 동일 origin. 사용자 선택 파일 외 제품끼리 연결·IPC/localhost/clipboard 상시 수집 없음. 외부망 제품을 업무 데이터 권한으로 실행/임베드하지 않는다.

## 4. 세 성장 경로와 공동체 패치

공직 생활 기록, 업무 학습·검토, 가상 세계 탐험은 각각 별도 원장/표시. 계급·공직 기간이나 작업 수량을 통합 점수/비행 성능/업무 기능 해금으로 사용하지 않는다. 수평적 장식 선택은 모든 사용자에게 대안 제공. 타 시스템에서 가져온 장식은 현재 앱의 보상 잔액이나 실제 성과를 바꾸지 못한다. 상호 장식 교환은 공용 enum 외형에 한정하며 entitlement/토큰 이전 없음. 이름·기록·성과가 공개 패치로 전파되지 않음. 정적 릴리스의 '마을 소식'은 검수한 제안에 따른 테마이며 전체 유저 집계가 아님. 초기 운영은 분기/소량 템플릿, 월드 업데이트 실패 시 Core 독립 유지.

## 5. 실제 수행한 합성 검사와 한계

독립 JS parsed-object oracle: 정확한 루트 키 4개 및 appearance 키 4개, format/catalog const, version 수치 1, 네 가지 enum membership. 전체 Cartesian product 360/360 통과. 음성 86/86 거절: 금지 키 15종×루트/중첩=30, 필수 키 누락 8, version 5, catalog 3, 필드 4×9 잘못된 값=36, null/array/Core backup/다른 패키지 4. 대표 compact fixture 142 ASCII bytes. 100회 단순 외형 대입 모형은 결과 동일. 재현 식: Object.keys(object).sort()가 expected와 정확히 같고 const 및 각 enum includes가 모두 true일 때만 허용. 합성 객체 한정, production parser·실제 raw JSON duplicate/UTF-8/depth/bytes, cross-language, storage/rollback/Windows/GPU 시험은 미수행. 이 수치로 보안 또는 제품 통과를 선언하지 않는다.

다음 승인 후 시험: 360개 fixture 및 86개 음성 + raw duplicate/escape duplicate/UTF-8 BOM/invalid/oversize/depth/prototype/Unicode/미래 버전, 형식 간 교차 import, 100회 적용·취소·저장 실패 및 기존 Core 백업 v1~v8 회귀, 네트워크 capture (Core 0, 월드 GET only), 동일 origin 공격/별도 프로필/권한 테스트, 렌더 parity 2D/3D 세 방향 및 소품 위치, 실제 사용자 5~8명 알 유형 구분·오해 관찰, 기존 v0.3/v0.4 성능·접근성 게이트. 모든 필수 실패는 연결 기능 중단, 독립 제품 정상 이용 가능. 실제 소스/자산 사용 및 배포 라이선스 별도 승인.

자료: https://json-schema.org/draft/2020-12/json-schema-validation ; https://json-schema.org/draft/2020-12/json-schema-core ; https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Same-origin_policy ; https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/performance ; https://csrc.nist.gov/Projects/SSDF . 2026-12-04 문헌 확인. 설계만 변경, 기존 운영 코드/의존성/배포 변경 없음.
