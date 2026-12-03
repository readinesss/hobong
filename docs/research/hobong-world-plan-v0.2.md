# 호봉월드: 제품 기획 및 기술 타당성 연구 v0.2

- 작성일: 2026-12-04 (KST)
- 상태: 기획/연구, 구현 승인 전
- 관련: #52 (한국 오픈월드 비행), #22 (복셀 360도 보기), #58 (기존 미니게임), #40 (진행 현황)
- PLAN AH 보조 기록. #52의 비행 경험을 보존하고 생활형 월드를 먼저 검증하는 대안이다.
- 근거 기준 커밋: 9dbb64fd8558a1863821d07f45a0a7229507f25b

## 1. 제품 정의와 가설

호봉이는 인사관리 화면의 장식이 아니라 사용자가 돌보는 캐릭터다. 월드는 공직 정보와 분리된 자율적 쉼터다. 핵심은 출석·점수·숙제가 아니라 잠깐 걷다가 예상하지 못한 장면을 발견하고 사진이나 기억으로 남기는 감정적 경험이다.

- H1: 5분 내 이동→발견→휴식/사진→귀환을 완결하면 스스로 다시 탐험하고 싶어 한다.
- H2: 현실 공직 성장과 외형의 연속성은 별도 캐릭터 생성보다 애착을 높인다. 본인이 선택하지 않은 공개, 실제 근속·급여 비교는 금지.
- H3: 작은 밀도 높은 구역이 빈 대형 지도보다 재미와 모바일 성능 모두 낫다.
- 반증: 초보 5명 중 4명 미만이 도움 없이 첫 사진 지점에 도착하거나 3명 미만이 자발적으로 한 번 더 탐험한다면 콘텐츠 확대보다 조작/장면을 재설계한다. 표본은 탐색적이며 통계적 입증이 아니다.

비목표: 첫 출시의 전국 실측 지도, 사실적 AAA 그래픽, 자유 채팅, 경제·거래, 계급/급여 경쟁, 실제 공무원 업무 데이터, 자동 GPS 추적, 매일 접속 강요. GTA급 표현은 #52의 장기 연구 목표이지 웹 MVP 약속이 아니다.

## 2. 참고 서비스와 차별화

소원등 개발자의 2026-12-03 공개 소개(https://news.hada.io/topic?id=38285): 동궁과 월지 배경의 달토끼, 풍등/탑승/비행, 사진, 교류, 정시 이벤트. Three.js, Blender GLB, 커스텀 셰이더, Workers/D1/Durable Objects(Hibernation)/R2를 사용한다고 밝힘. 모바일/동시접속 실측 부족도 명시. https://sowondeung.com/ 직접 실행은 이번 웹 도구로 접근되지 않아 화면·네트워크·프레임 측정 및 소스 감사를 하지 못했다. 공개 기술 소개는 자기보고이며 엔진 성능 벤치마크가 아니다.

채택할 원리: 1) 한 장면에 집중, 2) 바로 이동 가능, 3) 기억을 남기는 대표 상호작용, 4) 풍경을 타인과 함께 감상할 수 있게 확장. 소원등의 에셋, 셰이더, UI, 캐릭터, 소원등 자체 기능을 복제하지 않는다.

호봉만의 대표 상호작용은 '기억 엽서': 전망대에서 내 호봉이를 사진에 담고 날짜·장소(가상 지명)만 찍는다. 연가를 써야 하거나 공직 정보를 입력할 필요가 없다. 이후 미래의 나에게 편지, 은퇴 후 풍경, 집 꾸미기로 확장하되 개인 메모는 기본 로컬.

## 3. 첫 지역: 호봉마을 강변(가칭)

실제 한강을 모티브로 한 창작 구역. 실제 주소/기관의 축소판이 아니라 안전한 가상의 마을. #52 여의도–밤섬의 교량/수면/도시 실루엣을 압축한다.

| 구역 | 핵심 경험 | 첫 버전 |
| --- | --- | --- |
| 광장/나의 집 앞 | 조작 연습, 귀환, 안내 | 외관 및 귀환 지점 |
| 산책로·작은 공원 | 벤치, 나무, 바람, 발소리 | 걷기/앉기/감상 |
| 강변·교량 | 물결, 새, 건너기 | 한 개 교량, 충돌 |
| 노을 전망대 | 사진, 기념 엽서 | 사진 한 장 |
| 시청·철도역 | 세계관, 차후 이동 | 외관만, 잠긴 문 안내 |

초기 크기 제안 160×160m, 걷기 2.2m/s·달리기 4m/s, 주 동선 350~500m. 350m 순수 걷기 약 159초, 500m 약 227초; 감상 시간 포함 3~5분을 목표. 실제 거리/속도는 플레이테스트 후 조정. PC WASD/방향키, 카메라 드래그, E 상호작용, Esc 종료. 모바일 왼쪽 가상 스틱, 오른쪽 카메라 드래그, 큰 상호작용 버튼, 선택형 지점 탭 이동. 강제 1인칭·카메라 롤·멀미 유발 흔들림 없음. 움직임 줄이기, 무음 기본, 가독성 높은 한국어 UI. NPC는 작은 로컬 행동 루프만, AI API 필요 없음.

### 시각 설계

복셀 호봉이와 어울리는 한국형 미니어처 디오라마. 정갈한 단순한 실루엣, 제한된 색 팔레트, 부드러운 색온도·안개·그림자. 기하 디테일보다 노을/물/나무/거리의 구성에 집중. 첫 버전은 낮·노을 프리셋, 이후 시간·계절. 날씨는 수동 프리셋/기기 날짜(위치 불필요), 실제 기상 API는 별도 동의·비용 검토 후에만. 사진은 기본 로컬 Blob 다운로드, 캔버스 내 캐릭터/가상 장면만 포함. 위치·실명·급여가 들어가지 않는다.

## 4. 현재 코드로부터 확인한 재사용 가능성

- src/lib/character/voxel/from-look.ts: Look→VoxelInput, 48×48 기반 몸/눈/색/소품, voxelKey. 실제 계급·호봉·기분이 아니라 그림 조합으로 캐싱한다.
- src/lib/character/voxel/model.ts: modelJob (기본 8ms 단계 예산), buildModel, meshOf. 모형 32개 LRU 및 최근 메시 1개 캐시.
- src/lib/character/voxel/mesh.ts: VoxelMesh의 pos/nrm/cg Float32Array, count/faces/voxels. cg는 색 인덱스·묶음·표시. Three.js BufferGeometry로 변환 가능성이 높다. 좌표계(높이 방향, winding), 팔레트/그룹 매핑 및 애니메이션 피벗은 기존 renderer와 대조 실험 필요. 기존 모델을 리깅된 비행 캐릭터로 착각하지 않는다.
- vite.config.ts: vite-plugin-singlefile, 구형 브라우저 대상. scripts/postbuild.mjs: index.html/hobong.html 외 산출물 금지, fetch/WebSocket/동적 import/Worker/새창 등 식별자 금지, connect-src 'none'. 단순 지연 로딩만으로 기존 HTML에 게임을 붙일 수 없다.
- 새 월드는 별도 패키지/별도 빌드/별도 웹 origin. 같은 repo의 다른 path 또는 readinesss.github.io 다른 repo는 동일 origin이라 저장소 격리가 안 된다. 핵심 앱의 CSP/외부요청 금지/오프라인 보장을 절대로 완화하지 않는다. 사용자가 외형 파일을 직접 내려받아 월드에서 불러오는 방식부터 검증.

## 5. 렌더러 후보 및 선택 (가설)

| 후보 | 장점 | 비용/위험 | 결정 |
| --- | --- | --- | --- |
| Three.js + TS/Svelte | 작은 웹 런타임, 기존 배열 메시 직접 어댑터, GLB/InstancedMesh | 이동/충돌/월드 관리 자체 설계 | 1순위, WebGL2 |
| Babylon.js | 카메라/물리/툴링·WebGL/WebGPU | 추상화/기능 수 증가, wasm/패키지 비용 실측 필요 | 동일 장면 비교 후보 |
| PlayCanvas | 엔진/에디터, WebGL2/WebGPU fallback | 엔티티 모델 및 제작 환경 전환 | 동일 장면 비교 후보 |
| Godot 4 | 독립 게임 편집/네이티브 확장 | 웹은 호환성 WebGL2, WASM과 초기 로딩/모바일 제약 | PC 고화질 후속 후보 |
| 기존 WebGL 직접 구현 | 외부 라이브러리 없음 | 카메라·에셋·가시성·재질·툴링 비용 | 작은 호환성 2D 대안만 |

가중치: 모바일/브라우저 30%, 기존 캐릭터 통합 25%, 1인 유지보수 20%, 표현력 15%, 초기 다운로드/배포 10%. 순위는 정성 가설이며 실제 점수는 동일 카메라/모델/해상도 측정으로 산정. WebGPU는 optional 연구로만, 표준은 WebGL2. 지원 실패 시 2D 풍경/캐릭터 보기 또는 호봉으로 돌아가기. Three WebGLRenderer는 공식적으로 WebGL2를 사용하며 WebGPU는 MDN limited availability.

물리: 처음은 고정 60Hz 이동 시뮬레이션, dt 누적 상한, 바닥 높이/캡슐 대 단순 박스 충돌·안전 귀환. 계단/경사/복합 충돌이 실패하면 Rapier WASM kinematic controller 비교. Rapier는 ray/shape cast 기반 이동 보정 기능 제공. 자유 비행은 독립 상태(grounded/takeoff/flying/glide/landing), 수평선 유지, 충돌/착지부터. 초기에는 비행을 구현하지 않고 요구 사항만 설계.

에셋: Blender→GLB→검증→glTF Transform(meshopt/texture) 후보→해상도/파일크기 예산 검사→로컬 manifest. 단순 프롭은 절차적 생성, 반복 나무/가로등은 InstancedMesh, LOD·거리 컬링. KTX2·meshopt 디코더와 WASM은 월드 자체 origin에 고정 버전으로 호스팅하고 최초 로딩/메모리 이득 측정 후 채택. 이미지 색/광원 변경은 셰이더 상수부터, 복잡한 실시간 반사/그림자/후처리는 후순위. 라이선스 목록(원저작자/원URL/허용 범위/변경 및 attribution)을 함께 보관. 실제 지도/위성 사진/브랜드/건물 원본 복제는 별도 라이선스 조사 전 제외.

## 6. 구조 및 보안 경계

별도 월드 웹 배포는 미정이며 신규 서비스 계정·과금은 생성하지 않는다.

- 기존 Hobong core: 인사관리/급여/연가/로컬 저장, 기존 단일 HTML 및 postbuild 변경 없음.
- 순수 외형 어댑터: 버전 1, 허용 목록 외형 id/색/소품만, 임의 URL/HTML/스크립트/파일 경로 금지. JSON 최대 8 KiB 가설, 엄격 타입/범위/추가 키 거부. 사용자가 선택한 외형만 내보내며 rank/급여/기관/임용일/닉네임/승급일/연가/원본 백업은 절대 포함하지 않는다. 성장 형태와 훈장 자체도 근속 등을 추정할 수 있으므로 공유 전 미리보기와 일반 외형 선택 제공.
- 월드: input, simulation, scene, renderer, ui, assets, storage, photo. 규정 엔진과 원본 저장 모듈 import 금지. 저장은 별도 origin IndexedDB(사진/진행) + 설정(localStorage). 사진/진행 데이터 내보내기·삭제, 용량/실패/eviction 안내. GPU context loss 시 일시정지/복구 혹은 2D 전환. 탭 비활성 시 RAF/오디오/네트워크 중지 및 재개.
- 네트워크 없는 첫 버전은 설치나 로그인이 필요 없는 정적 사이트. 첫 진입에서만 월드 리소스 다운로드. 추후 오프라인 캐시 검토(서비스 워커는 월드만, 스코프 분리); 업무망 파일은 계속 독립 동작. 같은 origin 배포는 금지.
- 사진은 실제 뷰포트가 아니라 게임 렌더 타깃에서 합성, 외부 이미지/캔버스 오염 회피, 서버 전송 기본 없음.
- 공개 월드도 실제 직장/급여/계급 서버 수집 금지. 기본 익명 임시 ID, 기본 외형, 제한된 이모트만. 위치는 가상 좌표. 외부 콘텐츠/사용자 자유 텍스트/사진 업로드/친구 요청은 신고·차단·삭제·접근 제어·운영 인력의 계획을 먼저 확보한 뒤 검토. 정규식 필터만으로 개인정보/괴롭힘/유해 콘텐츠 해결 불가. 서버 보안/수집 최소화/보존 기한/비용 제한/삭제 정책 없으면 출시하지 않는다.

## 7. 성능 예산 및 실험 프로토콜

다음 숫자는 달성 결과가 아니라 첫 실험의 잠정 통과 기준이다.

| 항목 | 모바일 저사양 | 데스크톱 |
| --- | --- | --- |
| 첫 플레이 가능까지 (10Mbps, RTT 100ms, cold cache) | 6초 이하 목표 | 동일 |
| 초기 압축 전송량 | 3 MiB 이하 목표 | 동일 |
| 프레임 p95 (120초 고정 동선) | 33.3ms 이하 | 16.7ms 이하 |
| 장면 draw calls (평균) | 100 이하 | 200 이하 |
| 렌더 삼각형 (평균) | 100k 이하 | 300k 이하 |
| 텍스처+geometry GPU 추정량 | 64 MiB 이하 | 128 MiB 이하 |
| 입력 반영 p95 | 100ms 이하 | 70ms 이하 |
| 15분 탐험 | context loss/충돌/복구 불가 0 | 동일 |

3 MiB는 10Mbps에서 순수 전송만 약 2.52초. DNS/TLS/RTT·파싱·셰이더 컴파일·GPU 업로드는 별도. 기기 DPR 1~1.5 제한, 적응형 해상도; 한 프레임 측정으로 자동 품질을 오르내리지 않고 5초 이동평균과 히스테리시스. 30/60fps 옵션. 리소스 dispose 및 10회 입장/퇴장 반복, 캐시/메모리 증가 추적. 수면 저비용 파동 셰이더, 태양/그림자 1개, 먼 나무 단순화; 발열/배터리는 실제 15분 측정 기록.

실험은 엔진 버전/커밋/브라우저/기기 모델/OS/해상도/네트워크/시드/장면 해시 고정, 120초 워밍업 제외 구간 3회, p50/p95/p99 frame time, 1% low, drawcalls, triangles, bytes, 입력 지연, 첫 조작 가능 시간 기록. Chrome desktop+Android, Safari 실제 iPhone, Firefox desktop, 업무망 구형 브라우저(핵심만) 분리. Playwright는 기능과 오프라인 회귀용이며 소프트웨어 GPU CI FPS를 실기 성능으로 주장하지 않는다. context loss 확장으로 손실/복구, 화면 회전, 앱 백그라운드, touch cancel, 키보드 조작, 10회 구역 이동, 파일 검증을 시험한다.

## 8. 온라인 확장 연구 (MVP 이후, 미확정)

- 후보 A: Cloudflare Workers + 방 단위 Durable Objects + WebSocket. D1은 영속 데이터가 필요할 때, R2는 명시적 공개 사진 기능 승인 후. Hibernation은 조용한 방에 유리하나 계속 위치를 전송하는 활성 방은 비용이 발생한다.
- 후보 B: Colyseus + Node.js 서버. 권위형 상태 동기화와 룸/매치메이킹 도구, 상시 서버 운영 및 확장 부담.
- MVP에는 둘 다 없음. 이후 16~20명 방, 5~10Hz 위치/방향 업데이트, 클라이언트 보간, 서버 유효 범위/속도/권한/rate 제한. 포즈/인사만 허용, 개인 정보 없음. 5초 유실/30초 단절/재접속 시나리오와 상태 복구.

산술 부하 모델(실측 아님): 20명, 10Hz, 위치 페이로드 48B, 전체 브로드캐스트면 20×10×19×48=182,400 B/s(약 657 MB/h/방). 인접 8명만 전달하면 76,800 B/s(약 276 MB/h). 입력은 720,000 메시지/h/방, 공식 과금의 수신 WebSocket 20:1 비율을 단순 적용하면 36,000 과금 요청 상당(연결/API/저장/CPU/재시도/프로토콜 오버헤드 제외). 동시 인원·시간대·실제 메시지 크기·요금표로 추후 검증; 무료 운영 보장 없음. 첫 멀티플레이 목표는 1~2개 방 20명 부하 시험, p95 전파 250ms 이하, 비정상 이동 거부, 초과 입장 제한, 대기열/오프라인 대체 및 월 상한을 승인한 뒤 공개.

## 9. 개발 단계와 진행/중단 조건

| 단계 | 산출물 | 다음 단계 조건 |
| --- | --- | --- |
| P0 기획 | 이 문서, 위험/출처/검증 기준 | 사용자 기획 승인, 다른 AI 반증 |
| P1 기술 검증 | 별도 테스트 페이지, primitive 강변, 메시 어댑터, 엔진 비교 CSV | 3회 성능 측정 및 보안 경계 확인 |
| P2 수직 시제품 | 작은 마을, 이동/충돌/카메라/사진, 모바일 조작 | 탐색적 사용성 H1~H3, 성능 통과 |
| P3 감성 고도화 | 낮·노을·환경음·앉기·기억 엽서 | 실제 기기 15분, 재방문 관찰 |
| P4 외형·비행 | 외형 파일, 1개 성장 형태, 비행/착륙, 저장 | #52의 첫 코스 완주, 개인정보 회귀 |
| P5 생활 확장 | 집·도감·계절·가상 도시 | 신규 구역 제작 비용 및 사용자 평가 |
| P6 교류 | 익명 소규모 방/이모트 | 비용/보안/신고/차단/부하 검증 |

P1 작업 분리: 에이전트 A 동일 장면 렌더러 비교; B 기존 복셀 좌표/팔레트/피벗 어댑터; C 입력 및 안전 충돌/접근성; D 개인정보 경계 및 빌드 분리 독립 검증. 공통 fixture와 측정 프로토콜 먼저 고정하고 서로의 작업 브랜치를 덮지 않는다. 실험이 실패하면 숫자를 낮춰 통과시킨 척하지 말고 2D/소형 씬/고정 카메라 대안으로 축소. 개발 승인 전 신규 코드/서버/구독/실제 배포 변경 금지.

## 10. 자료 및 검증 상태

공식 문서/개발자 자기보고, 2026-12-04 KST 조사. 버전은 P1에서 lockfile로 확정. 라이선스는 실제 버전의 LICENSE 및 transitive dependencies를 확인.

- 소원등 개발자 소개: https://news.hada.io/topic?id=38285
- Three.js WebGLRenderer: https://threejs.org/docs/pages/WebGLRenderer
- Three.js WebGPURenderer: https://threejs.org/manual/pages/webgpurenderer
- Three.js BufferGeometry: https://threejs.org/docs/pages/BufferGeometry.html
- Three.js InstancedMesh: https://threejs.org/docs/pages/InstancedMesh.html
- Three.js GLTFLoader: https://threejs.org/docs/pages/GLTFLoader.html
- Three.js 리소스 해제: https://threejs.org/manual/pages/cleanup.html
- Babylon.js 사양: https://www.babylonjs.com/specifications/
- PlayCanvas 엔진: https://developer.playcanvas.com/user-manual/engine/
- Godot 웹 export: https://docs.godotengine.org/ko/4.x/tutorials/export/exporting_for_web.html
- MDN WebGPU 지원: https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API
- MDN 동일 출처 정책: https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Same-origin_policy
- MDN 저장소: https://developer.mozilla.org/en-US/docs/Web/API/Web_Storage_API
- MDN WebGL context loss: https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/webglcontextlost_event
- Rapier character controller: https://rapier.rs/docs/user_guides/javascript/character_controller/
- glTF Transform: https://gltf-transform.dev/
- Colyseus: https://docs.colyseus.io/
- Durable Objects WebSockets: https://developers.cloudflare.com/durable-objects/best-practices/websockets/
- Durable Objects 가격: https://developers.cloudflare.com/durable-objects/platform/pricing/

검증: 기존 저장소 소스 정적 읽기, 공개 공식 기술 문서, 산술 부하/동선 계산. 미검증: 직접 실행·엔진 벤치마크·실제 기기·사용자 테스트·서버 비용 실측·에셋 라이선스 실물·실제 설치/배포. 이번 변경은 문서뿐이며 구현 결과를 주장하지 않는다.
