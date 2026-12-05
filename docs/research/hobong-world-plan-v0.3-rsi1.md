# 호봉월드 RSI 1차 — 기획 v0.3 (PLAN AI 보조 기록)

2026-12-04 KST · 기획/연구 전용 · #52, PR #70. v0.2 원본은 보존한다. 기준 8b81ff5f (기획), 9dbb64fd (운영 소스). 이번에는 공식 자료/공개 페이지/정적 소스/산술 검증만 수행하고 게임 코드, 실제 사용자 실험, 서버 개설, 결제, 배포는 하지 않는다.

## 1. RSI 방법 및 독립 반증

1. 반대 가설: 최초 연구의 세계 크기·콘텐츠·기술 선정·안전성을 사실로 취급하지 않고 제품을 실패시킬 가정을 도출했다.
2. 외부 근거: 유사 서비스의 공식 소개, 개발자 회고, 브라우저/엔진 공식 문서, 과금표, 보안 지침과 비교했다. 개발자 자기보고와 실제 측정은 구별한다.
3. 대안 경쟁: 감상형/생활형/이동형을 비교하고 비용이 낮으면서 반증 가능한 혼합안을 선택했다.
4. 재검토: 그 혼합안 자체에 재반증을 적용해 필수 비행 범위, 저장/원점 격리, 품질 수치 및 멀티플레이 비용을 수정했다.
5. 평가: 실험계획·통과 기준·철회 조건을 고정했다. 검증되지 않은 품질이나 선호를 달성치로 표시하지 않는다.

| v0.2 주장 | 반증 또는 잠재 실패 | v0.3 결정 |
| --- | --- | --- |
| 160m 월드 산책과 사진이면 재방문 | 사진 한 번이면 소진, 500m 반복 이동 피로 | 80~120m 핵심 구역, 이동 자체를 검증 |
| 비행은 P4 | 새 캐릭터의 강점이 늦어져 독창성 검증 실패 | 첫 기술 검증에서 짧은 활공과 착지 |
| 현실 공직 성장 연동 | 업무 피로의 재현·추론 가능한 신분 노출 | 월드에서 자유로운 외형, 인사/보상 연동 없음 |
| 3~5분 동선 고정 | 짧은 휴식과 긴 몰입의 요구가 상이 | 30초/3분/10분 선택, 즉시 귀환 |
| 사진 중심 | 사진을 싫어하는 사람 및 빈 공간 문제 | 환경 반응, 호봉이 표현, 기억 엽서 선택 |
| Three.js 우선 | 특정 장면 성능 근거 부족 | 실험 우선 후보, PlayCanvas를 강한 비교 대상으로 |
| WebGPU 대안 | 단순 백엔드 전환으로 GLSL 유지 불가 | 재질 표준화, WebGL2 기준, TSL 별도 실험 |
| GPU 64MiB 목표 | 실제 GPU 메모리 API 부재, 렌더 타깃 누락 | 추정 항목 분리, 실기 context loss/온도 포함 |
| p95 16.7ms | 60Hz vsync 양자화·고주사율에서 오판 | rAF 분포, missed refresh, JS/GPU 분리 |
| 저장 origin 분리 | XSS, opener, referrer, 외형으로 신분 추론 남음 | 격리+독립 외형+헤더+허용목록+악성 입력 검증 |
| Hibernation이면 무료 | 활동량, 방 수, timers, 일일 할당에 따라 초과 | 무료 정적 기본, 온라인 opt-in, 비용 상한 |
| 네트워크 없는 웹 | 최초 정적 자산 요청은 존재 | 서버 통신 없음과 오프라인 재방문 구분 |

## 2. 유사 제품 비교: 기능이 아니라 메커니즘

| 자료 | 확인된 특성 | 채택할 가설 | 채택하지 않을 것 |
| --- | --- | --- | --- |
| 소원등 (2026-12-03 소개, 현재 페이지 텍스트) | 바닥 탭 이동, 드래그 시점, 이름 없이 둘러보기, 친구 링크, 사진·연등 | 튜토리얼 없이 첫 행동, 자동 감상, 의미 있는 한 장면 | 사용자 사진/문구 공개, 유료 등, 정규식 검수 의존 |
| A Short Hike (2019, GDC 회고) | 등반·활공·자유 탐험, 작은 범위 | 가시적인 랜드마크와 움직임의 즐거움 | 산 정상 도달 강제, 전용 플랫폼 자산 복제 |
| Animal Crossing (공식 소개) | 실제 시각/계절 변화와 수집·꾸미기 | 작은 환경 변화와 나의 공간 | 매일 과제·접속 압박, 대량 NPC 콘텐츠 |
| Journey (공식 소개) | 익명 동행 | 함께 풍경 보기만으로 교류 | 계정/실명/채팅 필수 |
| Sky (공식 도움말, 2026-04-14 변경) | 공유 공간/기억과 공동 창작 | 비언어적 반응과 기념 장면 | 공개 UGC·통화·복잡한 moderation |
| Townscaper (공식 Steam) | 명시적 목표 없는 조형 장난감 | 목적 없는 배치 자체의 즉각적 즐거움 | 범용 건축 편집기 |
| Slow Roads (개발자 web.dev 사례) | 브라우저 WebGL 절차 생성 풍경·운전 | 움직임, 뷰, 재현 가능한 시드, 거리 기반 최적화 | 무한 맵을 초기 요구로 |

소원등 원문 HTML은 이번에 확인했다. 실제 GPU 렌더 장면/프레임/서버 연결은 실행·측정하지 못했다. 나머지도 공식 설명 및 회고에 근거한 디자인 추론이며 호봉 사용자에게 동일하게 통한다는 증거는 아니다.

## 3. 제품 방향: '퇴근 후 작은 여행' (가칭)

핵심 정체성: 호봉이는 사용자의 업무를 대신 수행하는 인사 아바타가 아니라, 나와 시간을 보내는 새 친구. 현실 연가를 써야 여행할 수 있는 규칙, 가상 급여/직급 경쟁, 연속 접속 보상, 부재 페널티 없음. 게임 시작부터 기본 외형 선택 가능. 공직 상징은 선택적 소품·한국형 풍경에 남기되 실제 기관/신분과 무관.

세 가지 대안: A 감상/산책 (제작 간단하나 금방 소진), B 생활/꾸미기 (애착 강하나 콘텐츠/저장 증가), C 비행/발견 (호봉 정체성 강하나 조작·멀미/충돌 난이도). B+C의 최소 혼합, A는 언제든 선택 가능한 감상 모드로 남긴다. 이 선택은 사용자 실험 전 가설이다.

### 첫 30초, 3분, 10분

- 0~30초: 계정/닉네임/인사 파일 입력 없이 강변 작은 집 앞 등장. 탭/방향키 이동, 호봉의 한 번 날갯짓/고개 돌림, 화면에 보이는 첫 나무나 다리.
- 30초~3분: 강변 보행 → 낮은 언덕에서 짧은 활공 → 물가 반응 → 전망대 또는 자유 귀환. 사진은 강제하지 않는다.
- 3~10분: 다른 빛의 프리셋, 두 번째 장소, 벤치 앉기, 기념 엽서/로컬 앨범. 지형을 채우기 전에 먼저 3분 루프가 성공해야 한다.
- 장기: 집 앞 작은 정원에 엽서를 전시, 자율적인 NPC 1~2종, 새 장소를 여는 방식은 탐험/사용자 선택으로. 실시간 이벤트에 놓치면 손해 보는 보상 금지. 실제 시간과 별도로 낮/노을/밤을 즉시 선택 가능.

### 첫 구역: 100m 안팎의 가상 강변

80~120m 가설. 주요 보행 120~220m, 속도 2.2m/s이면 55~100초. 20~40m 활공 구간, 3개의 랜드마크(집, 작은 다리, 전망대), 5개의 가까운 상호작용(인사, 앉기, 날갯짓, 물결, 사진). 1인칭 대신 3인칭 고정 수평선, 조작 리맵/민감도, 탭 목적지 이동과 스틱 옵션. 모바일 한 손 탭 이동과 2손 직접 조작 모두 실험. 실패 없이 언제든 집 귀환.

그래픽은 부드러운 색감의 한국형 복셀/미니어처. 건물·나무는 블록감이 있으나 물/하늘은 부드럽게. 소원등의 에셋 및 셰이더는 사용하지 않는다. 2개의 제한된 팔레트(맑은 낮, 석양), 실시간 그림자 대신 미리 구운 AO/캐릭터 접촉 그림자 비교, 물 반사 대신 단순 왜곡/하늘색 혼합. 강제 DOF/블룸/모션블러 금지. 하이엔드는 옵션이며 기기별 우선순위는 조작 가독성, 호봉이 실루엣, 프레임, 빛의 품질 순.

자유 이동은 초기 랜드마크의 위치 기억, 카메라 재중앙, 명시적 힌트, 움직임 줄이기, 사운드 OFF. 뷰가 끊기면 페이드. 2D 감상 모드는 동일 앨범/귀환 제공. 아바타에 실명·직장 등은 표기하지 않는다.

## 4. 엔진 결정과 자료 비교

2026-10-01 외부 재현 공개 draw-call 비교는 100 종류 복잡한 재질/메시, 그림자 1 pass, DPR1, MSAA off, 3기기, 5 warm-up+20 frames 조건. Android Pixel8 Pro Chrome154에서 PlayCanvas 2.23.0 WebGL2 2.16µs/draw, Three r186 2.43, Babylon 9.29 5.93. 동일 Android WebGPU는 1.63/5.66/9.25µs/draw. 이 숫자는 외부 벤치의 CPU 비용이며 호봉월드 FPS가 아니다. 저자 이해관계/실험 조건, 20프레임 표본과 그림자·고유 재질·1k~5k box 부하가 실제 100 draw 목표와 다른 점 때문에 엔진 순위 일반화 금지.

Three WebGPURenderer 공식 가이드: WebGL2 fallback 제공하지만 ShaderMaterial/RawShaderMaterial/onBeforeCompile·EffectComposer는 그대로 호환되지 않아 TSL/node material 경로가 필요하고 일부 상황 WebGLRenderer가 유리. 따라서 WebGLRenderer + 표준 MeshStandardMaterial/공통 재질 명세 우선, 작은 물 재질은 backend adapter에 한정. WebGPU를 채택해도 동일 장면의 시각 동등성과 실제 프레임 비교 통과 후 별도 선택. WebGPU 미지원 자체가 저사양/지원 실패를 뜻하지 않는다.

1차 후보 Three.js/TS, 2차 PlayCanvas, 3차 Babylon.js는 동일 장면에서 비교한다. Godot 네이티브는 장기 PC 옵션. 기존 복셀 mesh.ts의 non-indexed pos/nrm/cg 배열과 기존 모델/팔레트/그룹을 공통 fixture로 사용. 순수 외형 DTO에서 생성기 입력 재구성, 좌표계 winding/face/group/눈·소품/피벗 검증. CPU 메시 배열과 GPU 업로드 복제량 별도. 팔레트 인덱스 색변환(sRGB/linear), 렌더 그룹별 피벗과 기본 자세 정면 대조, 걸음 2다리/날개 2개 및 착지 상태. 캐릭터 인식 실패 시 단순 GLB 1종을 임시 비교 모델로 사용하되 실제 기존 외형 재사용 성공으로 간주하지 않는다.

물리 초기 단순 높이장/박스/캡슐 충돌 + 고정 tick, 빠른 활공은 swept collision 또는 substeps를 검증한다. dt clamp 및 처리 지연 시 시간 따라잡기 상한. 끼임/지도 밖/낙하/재개는 마지막 안전 지점. Rapier의 도입은 경사·계단·터널링 문제를 자체 충돌이 해결하지 못할 때. Navmesh는 목적지 탭이 유효 구역만 가리키는 간단한 graph로 시작. Svelte는 DOM UI에만, 프레임 루프는 렌더/시뮬레이션 별도 상태. UI 읽기는 낮은 빈도로, reactive state 60fps 대량 갱신 금지. 좌표와 시간에 재현 가능한 시드.

## 5. 성능 및 실제 검증 계획

첫 진입 3MiB/10Mbps = 전송 약 2.52초(10^6 b/s); DNS/TLS·CPU·디코딩 별도. 3MiB는 전체 세계가 아니라 첫 조작까지 필수 전송. HTML→조작 가능(T0 navigationStart부터 첫 유효 조작의 실제 화면 반영까지), cold/warm 분리. 자산별 transferSize, 압축 디코드 바이트 및 GPU 추정 분리. Shader warm-up은 첫 조작 지연 또는 중간 hitch를 옮길 뿐이므로 별도 기록. KTX2는 실제 텍스처 포맷 지원 확인과 transcode 비용 비교 후 적용, meshopt/GLB glTF validator, 에셋 라이선스/SBOM 필수. 모든 외부 CDN 대신 동일 origin 해시 자산.

비용 산술: RGBA8 2048² texture 16MiB, 전체 mip chain 약 21.33MiB; 1024² 약 5.33MiB. 네 장만으로 85.33MiB vs 21.33MiB. DPR2→1.25는 픽셀 수 60.94% 감소(동일 CSS viewport), 실제 FPS 향상률은 미측정. 인스턴싱은 draw 감소에 유리하지만 거대한 한 덩어리는 컬링 단위 악화; 16~32m 타일별 묶음 비교. 동적 그림자, 알파 overdraw, render target·depth/MSAA/mip 및 사진 캡처 순간의 임시 할당 포함. WebGL VRAM 총량/사용량 직접 조회 불가; 모델로 추정 및 context loss 기록. 렌더러 내부 재사용 캐시는 메모리 누수와 구분.

| 목표 | 정의 | 최초 게이트 |
| --- | --- | --- |
| 모바일 30fps | 목표 30Hz pacing, 120초 표시 interval p95≤36ms, 50ms 초과 비율≤1% | 기본 기기 3회 |
| PC 60fps | 60Hz 기준 p95≤19ms, 33.4ms 초과≤1% | 3회 |
| 로딩 | 10Mbps/100ms RTT cold first interactive p95≤6초 | 20회, p50/p95/최악 |
| draw/triangles | main+shadow+post 합산, p95 모바일 100/100k 이하 | 렌더러 공통 fixture |
| 메모리 | 텍스처/geometry/render-target 추정 peak 64MiB 모바일, 128MiB PC | 초과 원인 분해 |
| 입력 | 포인터/키 입력 timestamp→시뮬 적용→다음 렌더 제출 p95 100ms/70ms, 실제 input-to-photon은 고속 촬영 별도 | 100회 |
| 안정성 | 15분 발열/스로틀, 10회 입퇴장, 숨김/회전/복구 | fatal/데이터 손실 0 |

수치 재조정 이유: v0.2의 정확히 16.7/33.3ms p95 경계는 vsync/시계 오차 및 refresh rate 차이로 오판 가능. 목표 fps는 유지하고 60Hz 실측 허용 오차/놓친 프레임 비율 추가. 120Hz 이상 기기는 목표 FPS cap별 expected frame interval로 별도 보고. rAF는 제출 기회 지표이지 GPU 표시 완료 보장 아님. p99, 1% low 정의(느린 1% frame interval 평균의 역수), JS time, GPU timer query 지원 시 disjoint 샘플 제외, 미지원은 N/A. LoAF는 일부 브라우저 지원 제한으로 진단 보조만. 배터리/온도 직접 관찰, 브라우저에서 얻을 수 없는 온도 지표는 추정하지 않는다.

동일 장면 테스트: 시드, glTF/mesh hash, 카메라 경로, 해상도/AA/shadow/color-space, 브라우저/엔진 lockfile, 기기/OS, warm-up 15초, 120초 기록, 무작위 AB/BA 순서 3회, 각 실행 전 냉각/초기화. 3회 중앙값과 worst, raw JSON/CSV 저장. 실제 Android 중급/저가 2대, iPhone 1대, GPU 없는/내장그래픽 PC, 외장 GPU PC는 확보한 기기 모델과 조건을 명시. CI 소프트웨어 GPU는 기능만. 동일 장면의 재질 차이는 스크린샷 검토. 성능/용량 예산과 개발 난이도·유지보수 비교를 모두 기록. 모바일에서 낙제하면 구역/그림자/해상도/렌더 방식 축소, WebGPU만 켜서 통과시키지 않는다.

## 6. 운영비 모델 및 네트워크

2026-12-04 확인 Cloudflare 공식 요금: static assets 요청·저장 무료, Worker 호출 별도 과금. DO Free 100,000 billable requests/day, 13,000 GB-s/day(UTC 기준). Paid 기본 $5/mo, 요청 1M 포함, 초과 $0.15/M, 400k GB-s 포함, 초과 $12.50/M. 초과 차원마다 다음 백만 단위로 올림, 128MB=0.128GB, inbound WS 20:1 요청 환산, outgoing 메시지는 DO 요청 요금 없음(네트워크 처리량은 발생). 적극 활동 중인 방이 전시간 메모리 활성이라는 보수적 가정; sparse hibernation 실제 사용은 따로 측정.

30일·동일 인원·활동시간·수신 주파수 고정, 30분마다 접속 세션 교체, 방당 활성시간 합산, 나머지 시간 hibernate. 다른 앱이 같은 계정 포함량을 사용하지 않는 가정. 수식 messages = rooms × n × hz × h × 3600 ×30; connections = rooms × n × h ×2 ×30; billable = messages/20+connections; duration = rooms×h×3600×30×0.128. Paid = 5+ceil(max(0,billable-1e6)/1e6)×0.15+ceil(max(0,duration-400000)/1e6)×12.50.

| 가정 | 요청 상당/월 | GB-s/월 | DO+기본 Paid |
| --- | ---: | ---: | ---: |
| 1방·8명·2Hz·2h/day | 173,760 | 27,648 | $5.00 (Free 가능성) |
| 5방·20명·5Hz·8h/day | 21,648,000 | 552,960 | $20.65 |
| 20방·20명·10Hz·24h/day | 518,976,000 | 6,635,520 | $170.20 |

소규모 Free 예시는 하루 요청 5,792, 921.6 GB-s; 공식 제한 이내의 모델. 다른 Workers 호출, CPU, 입장 토큰, 기록/스토리지, 도메인, 개발/운영 인력, 세금 및 공격/재시도 제외. 실제 인보이스나 전체 비용이 아니다. 무료 정적 호스팅만으로 싱글플레이 제공 가능성을 우선한다. 호스팅 로그/IP 처리 및 이용약관 별도 확인. 2026-11-13 도입 제품별 spending limit은 계정 단위이며 저장된 데이터 과금 등이 pause 후에도 계속될 수 있다. 앱 자체 방/입장/메시지 총량 제한, 온라인 차단 kill switch, 비용 알림+provider limit을 중첩. 상한 설정은 별도 사용자 승인. 결제·계정 미생성.

20명 5Hz 48B payload, 전원 전달: 91,200B/s=328.32MB/h/방, 근접 8명만 전달 38,400B/s=138.24MB/h(헤더/직렬화/스냅샷 미포함). 전송량은 요금이 아닌 CPU/배터리/네트워크 지표. 위치 갱신은 이동할 때 5Hz, 정지 시 상태 변화/느린 heartbeat, 전송 지연이 높을 때 rate 낮춤; 10Hz를 무조건 송신하지 않는다. 한 방 20명보다 4~8명 비공개 동행 가설부터 검증. 클라 보간, seq/timestamp, server speed bounds, 접속·토큰·메시지 rate/size 제한, 큐/백프레셔, 30초 idle/재접속 복구 실험. DO hibernation은 지속 timer 등으로 실패할 수 있으므로 활성시간/metrics와 청구내역 대조. 위치 영속 저장 없음. 항상 혼자 놀 수 있다.

## 7. 보안·개인정보·운영 설계

기존 Core의 CSP와 금지 API 검사, 업무망 single HTML은 절대 완화하지 않는다. 월드는 별도 배포 origin 및 독립 프로젝트, core 저장소 키를 월드에서 읽지 않음. 같은 github.io host의 path 분리 불가. 별도 출처가 XSS와 추적을 자동 제거하지는 않는다. 초기 연결은 사용자가 직접 별도 사이트를 열고 외형 파일을 선택하는 두 단계. 링크 편의성은 별도 사용자 승인 및 core 기존 무통신 검사 유지 확인 후 검토. 개인정보 포함 URL/referrer 금지, noreferrer/noopener 및 COOP(호스팅 설정 가능), Referrer-Policy no-referrer, CSP default-src none·script/style/img/connect 등 최소 허용·frame-ancestors none·object-src none, permissions policy 카메라/마이크/위치 차단. 동일 origin 정적 GLB 로드에 필요한 connect-src self만 검토(첫 정적 로딩은 네트워크 요청이며 API 서버 없음). 오프라인 재입장은 PWA/caching 검증 이후만 약속. 월드에서 실제 공직 인사 데이터/원본 백업은 처리 불가.

외형 파일은 schema v1, 고정 허용 id/색/소품 enum과 유한 크기, 최대 8KiB, 알 수 없는 키/버전/URL/HTML/중복 키/깊은 nesting/악성 prototype 키 거부. JSON 읽기 이전 크기, parser 후 검증. 기본 외형은 인사와 무관, 성장형/대우 훈장으로 근속 추론 가능하므로 온라인 공개는 별도 익명 외형만 허용. 앨범은 Blob IndexedDB, 원본 캔버스 게임 장면만, 저장 실패/삭제/백업 안내; browser storage eviction은 정상 위험. 50장×최대 500KiB=약 24.4MiB 예산 가설, PNG/JPEG/WebP 비교(실제 파일 크기 조건), 원치 않는 사진 자동 촬영 없음. 원본 파일에 스크린샷 주변 UI나 실명 등이 들어가지 않는지 확인. 이전 기기에서 복원은 수동 파일, 저장 영구 보장 금지.

온라인 위협: CSWSH(Origin exact allowlist + 짧은 만료 일회성 방 토큰, 토큰 URL 노출 금지, 세션/메시지 authorization), 도청(WSS), 재전송/가짜 위치/임의 appearance, 연결 폭주·cost exhaustion, 잘못된 방 조회, 외형 파일 parser/asset injection, XSS/공급망. 방 토큰 전달 방식과 갱신/회수는 별도 검토. 방 입장/재접속 제한, 정상 이동 한계, 방당 8명 초기 제한, 전체 cap, 최대 512B 위치 이벤트, malformed 및 초과 rate 폐기/연결 제한, 키 rotation. 서버 로그는 보안 목적 최소화, token/원본 payload/사진/IP 전체를 애플리케이션 로그에 남기지 않는다. 호스팅 기본 로그/IP 정책 확인, 보존/삭제/공개 약관 및 취약점 제보 절차. 아이/청소년 참여 가능성 고려해 공개 텍스트/사진/음성/친구 추적 및 결제는 운영 검토 전 금지, 이모트 제한 및 즉시 차단/퇴장. OWASP 지침을 참고한 설계이며 침투 검증 완료가 아니다.

공급망: 패키지 고정 버전·lockfile·hash, 공식 레지스트리, 소프트웨어 의존성 라이선스 및 취약점 검토. 외부 에셋은 원본 URL/라이선스/저작자/변경/재배포 조건 기록, 배경 음악·글꼴·지도 포함. 외부 GLB URI/data URI 폭탄/압축 폭탄 금지, 내부 승인 에셋 manifest만. CSP 완화 요구 라이브러리는 다른 구현으로 비교. 국내 지도/건물 정확 복제나 위치정보 API 필요 없음.

## 8. 실험 설계 및 사전 등록

실제 게임 개발 전 계획 승인, 아래는 승인 후 기술 검증용 프로토타입의 요구사항이다. 현재 실행하지 않음.

A 이동: 동일 크기/텍스처/조작의 걸음 전용 vs 걸음+짧은 활공, 순서 교차; 5명 파일럿(탐색), 본 비교 12명 이상 가능한 경우(확증 아님). 초행에서 설명 없이 60초 내 첫 랜드마크, 3분 내 안전 귀환 80% 목표; 좌절/멀미/조작 실패 관찰, 5점 이동 즐거움, 중단 요청. 활공이 재미 평균을 개선하지 않고 오류/멀미가 늘면 자동 활공/탭 이동을 우선. 강제 비행 금지.
B 재방문: 정적 풍경+사진 vs 환경 반응+선택 가능한 시간 프리셋, 노출 시간 동일; 3분 후 추가 플레이 선택 비율 및 48~72h 자연 재방문(선택/동의, 추적 금지, 연구자가 동의 기반 관찰 기록), 사진 강요 없음. 신규성 편향과 순서 효과 분리. 5명 중 3명 추가 탐험은 파일럿 게이트일 뿐 통계 검정 아님. 재방문 낮으면 맵 확장 정지.
C 카메라: 고정 추적/수동 회전/탭 자동 이동. 실제 iPhone/Android·키보드, 민감도/화면 회전/한 손. 색·소리 없이 모든 목표 가능.
D 외형: 기존 복셀 3종의 정면/옆/뒤/걸음/활공, 외형 일치 블라인드 관찰 및 캡처 diff, rank/salary/date가 DTO/network/log에 없음. 8KiB 초과·키 변조·스크립트·URL·중복·낮은 버전·새 버전·손상 등 fixture에서 안전 실패. 월드 코드에 Core store/규정 의존 없어야 함.
E 렌더러: 동일 fixture/조건과 3회 반복, 지표 5절. PlayCanvas 우위가 3회 이상 안정적이고 유지보수·메시 재사용 가능하면 엔진 변경. 10% 차이는 노이즈 여부 확인 후 판단; 모바일 필수 게이트 탈락은 점수로 보상 불가.
F 비용/장애: 1→8→20명 부하, 0/2/5/10Hz, p95 latency/loss/reconnect, 멀티플레이 차단 후 싱글 유지. 요금 모델·메트릭·실제 billable duration 비교. 예산에 못 맞추면 비공개 방/비동기 로컬 공유 또는 온라인 취소.
G 격리: 두 origin 상호 storage 읽기 실패, core HTML 무통신 테스트 그대로, 외형 외 전송 캡처 0, XSS/오리진/토큰 변조/과다 연결/세션 만료 검증, 오프라인 실패 복구. 보안 게이트는 편의나 재미 점수로 상쇄 불가.

P0 v0.3 완료(문헌/산술/기획만). P1 작은 이동/활공·렌더 비교·격리 검증; P2 3분 감성 수직 slice, 싱글; P3 외형 어댑터/앨범·꾸미기 1종, 시즌 프리셋; P4 첫 한국형 구역 확장 및 본격 비행; P5 익명 비공개 동행(승인/비용/안전 별도); P6 공개 월드(유저 필요와 운영 역량 입증 시에만). 실험은 독립 브랜치, 기존 #58/#49 건드리지 않음. 실패하면 축소하거나 중단, 변경된 기준은 이유와 날짜 기록.

## 9. 출처 (2026-12-04 확인)

- 소원등: https://sowondeung.com/ ; 개발자 공개 글 https://news.hada.io/topic?id=38285 (2026-12-03)
- A Short Hike: https://store.steampowered.com/app/1055540/AShortHike/ ; GDC https://www.gdcvault.com/play/1026613/
- Animal Crossing: https://animalcrossing.nintendo.com/new-horizons/explore/
- Journey: https://thatgamecompany.com/journey/
- Sky: https://thatgamecompany.helpshift.com/hc/en/17-sky-children-of-the-light/faq/1447-update-33-0---april-14th-2026/
- Townscaper: https://store.steampowered.com/app/1291340/Townscaper/
- Slow Roads 개발자 사례: https://web.dev/case-studies/slow-roads
- Three WebGLRenderer: https://threejs.org/docs/pages/WebGLRenderer ; WebGPU: https://threejs.org/manual/pages/webgpurenderer ; dispose: https://threejs.org/manual/pages/how-to-dispose-of-objects.html
- 외부 벤치(2026-10-01): https://github.com/mvaligursky/web-engines-compare/blob/main/results/2026-10-01/README.md ; PlayCanvas profiler https://developer.playcanvas.com/user-manual/optimization/
- MDN WebGL: https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices ; WebGPU https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API ; Page Visibility https://developer.mozilla.org/en-US/docs/Web/API/Page_Visibility_API ; LoAF https://developer.mozilla.org/en-US/docs/Web/API/PerformanceLongAnimationFrameTiming
- Khronos glTF/KTX https://www.khronos.org/gltf/ ; https://www.khronos.org/ktx/
- 접근성 https://gameaccessibilityguidelines.com/basic/
- Cloudflare DO pricing https://developers.cloudflare.com/durable-objects/platform/pricing/ ; lifecycle https://developers.cloudflare.com/durable-objects/concepts/durable-object-lifecycle/ ; static assets https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/ (2026-11-12 갱신); spend limit https://developers.cloudflare.com/durable-objects/platform/spend-management/ ; changelog https://developers.cloudflare.com/changelog/post/2026-11-13-spend-management/ ; headers https://developers.cloudflare.com/workers/static-assets/headers/
- MDN same origin https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Same-origin_policy ; storage eviction https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria ; opener https://developer.mozilla.org/en-US/docs/Web/API/Window/opener
- OWASP https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html ; https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html

## 10. 결과 상태

문헌·기존 기획 비교, 소원등 HTML 읽기, 비용·동선·텍스처·DPR 산술 모델 직접 계산 확인. 실제 장면 실행, 사용자 실험, 엔진/프레임·서버 비용 계측, 실제 기기, 보안 침투, 배포 및 결제는 미수행. 1회 독립 연구이며 다수 에이전트의 실측이나 반복 실험을 수행한 것이 아니다. 가설을 더 엄격히 만들었지만 정식 개발 승인/구현 완료를 뜻하지 않는다.
