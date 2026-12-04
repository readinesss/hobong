# 데스크톱 위젯 아키텍처 v1.0 — PLAN AT 보조 연구

2026-12-04 · #85 · 운영 기준 9b924dae0511f49cc4c6c3bad18f6581cda516d7. 연구 전용. 구현·의존성·기존 CI·Pages·사용자 데이터는 변경하지 않는다. #70–76의 독립 제품/외형 전용 계약과 #82의 둥지 구현을 보존한다. 외부 비공개 프로젝트 자료를 복제하지 않는다.

## 1. 요구사항과 코드 감사

- `src/lib/app/home-layout.ts`의 8개 패널(status, today, growth, wallet, career, lifetime, leave, upcoming)을 안정적인 ID로 재사용한다. `src/screens/Home.svelte`는 배치와 개별 화면 컴포넌트를 이미 분리하지만 각 컴포넌트가 app/view 싱글턴과 내비게이션에 의존한다. 그대로 새 창에서 App 전체를 부팅하는 방식은 채택하지 않는다.
- `src/App.svelte`의 방문/성장/형태 발견/배지 효과와 `clock.start()`는 복수 창에서 중복 실행될 수 있다. `state.svelte.ts`의 dataGeneration·storage 이벤트·쓰기 직전 비교는 유용하지만 서로 다른 프로세스의 원자적 CAS는 아니다.
- `src/lib/store/schema.ts` 현재 schema 8, `backup.ts` MAX_BACKUP_BYTES 2 MiB, 기존 검증/마이그레이션/복구 정책 재사용. `hobong.prefs`에는 둥지와 최고 점수가 있으며 현재 임용정보 백업에 포함되지 않는다. 실제 운영 진단 47271251264에서 쓰기만 차단 시 알 상태 유실 확인: prefs의 #fresh()가 이전 디스크 상태를 다시 읽기 때문이다. 데스크톱을 얹기 전 이 P0 결함 별도 수정·회귀 시험.
- `vite.config.ts` 및 `scripts/postbuild.mjs`는 단일 HTML·해시 기반 script CSP·connect-src none·window.open/fetch/Worker 등 금지를 강제한다. Tauri IPC 또는 Electron preload를 기존 빌드에 혼입하거나 이 규칙을 약화하면 안 된다. 데스크톱 별도 entry/config/dist-desktop; 웹 기존 dist/index.html/hobong.html 동일 계약 및 세 엔진 CI 유지. 웹의 별도 팝업을 기본 구현으로 삼지 않는다. Document PiP는 브라우저 지원/탭당 하나/사용자 동작 제약 때문에 선택적 별도 연구이며, 기존 업무망 CSP/정책과 충돌하면 생략한다.

## 2. 공식 API 근거 및 비교

- Tauri 2: WebviewWindow setAlwaysOnTop, setIgnoreCursorEvents, 다중 창/투명 배경, tray, autostart, single-instance, global-shortcut. WebView2의 배경 alpha는 0 또는 255뿐이므로 CSS 표면 투명도와 OS 창 전체 opacity를 구분한다. CSS 투명 surface는 우선 제공, HWND layered opacity는 실제 조합 시험 전 지원 보장 금지. HWND 소유권 검증, 실패 시 안전한 불투명 모드; 상호작용 불가능하면 대안으로 전환. Tauri Rust 코드와 window label 기반 capabilities, 등록 custom command는 별도 권한/역할 검사 필수.
- Electron: BrowserWindow alwaysOnTop, setOpacity(Windows/macOS), setIgnoreMouseEvents, transparent frameless, tray, login item, single-instance. 투명 창 resize/입력/상위 권한 창 제한 존재. Chromium/Node 동봉으로 패치 부담과 자원 비용 실측 필요. contextIsolation/sandbox true, nodeIntegration false, 제한된 preload 메서드와 sender 검증.
- Windows 네이티브: C# WPF/WinUI/Win32 + WebView2로 화면 재사용, 또는 순수 Win32/WPF 투명 캐릭터만 보조 렌더링. SetWindowPos(HWND_TOPMOST), WS_EX_LAYERED/SetLayeredWindowAttributes, UpdateLayeredWindow, layered+WS_EX_TRANSPARENT. WPF WebView2 airspace/composition 제약; 실제 alpha·input hit test 조합 검증. Windows 전용 유지보수와 별도 UI 구현 비용.
- 웹: Document Picture-in-Picture는 일반 문서 표시 가능한 항상 위 창이지만 탭당 1개, 지원하지 않는 브라우저 및 정책 제약, 임의의 전역 창 opacity/클릭 통과/트레이 없음. 기존 배포형에서 불가한 메뉴는 숨기거나 기능 설명만 한다.

가중치 가정: 경량 25, 창 기능 확실성 25, 보안 20, Svelte 재사용 15, 유지관리 15. 1~5점 주관적 사전 점수(Tauri 5/3/4/5/4, Electron 2/5/4/5/4, native 4/5/4/2/3)로 4.15/3.90/3.80. 경량 5점을 창 기능으로 옮기면 Tauri와 Electron 동점(4.05); 10점 이동하면 Electron 우세(4.20 vs 3.95). 따라서 경량 우선 Tauri 2 조건부 1위, 측정 전 확정 금지. Windows native는 Tauri 작은 native helper 또는 최후 대안. 취약점/업무망 설치 제한/필수 기능 실패는 점수와 무관한 탈락 게이트.

## 3. 공통 엔진, 분리된 실행 환경

```text
공통 Svelte components / rules / calc / character / validation
  ├─ web entry → 기존 vite singlefile + postbuild/CSP → Pages, hobong.html
  └─ desktop entry → local bundled assets + restricted bridge
        ├─ main window: domain controller + 명령 검증 및 계산(기존 TS 엔진)
        ├─ Rust host: singleton, window registry, serialization, durable commit
        ├─ panel windows: 최소 read-only projection, UI만, no full App
        └─ character overlay: 기존 픽셀 자산, 가벼운 단독 renderer
```

공통 모델은 TS 그대로 유지하고 규정 수치를 Rust/C#로 재구현하지 않는다. 호스트가 단일 명령 큐/리비전/영속화 소유, 논리 controller가 계산·검증 담당. 위젯은 필요한 projection(패널 ID, revision, display values, deadline, masked state, sprite/look)만 받아 표시한다. host는 승인된 main renderer 발신자와 명령 타입·크기·현재 revision을 확인하며 위젯/외부 창의 인사자료 수정 요청은 거부. 위젯 연가 기록 버튼은 본창의 명시적 편집 화면으로 이동(초기 읽기 전용). 저장 성공 후만 saved ack/revision 증가/동기화, 쓰기 실패는 unsaved와 메모리 초안 명시/복구 선택, 디스크 이전값 재읽기로 초안 삭제 금지. commit은 같은 볼륨 temp+flush+검증+원자 교체+이전 정상본 보존; Windows 파일 잠금/충돌/전원 장애 실측. 중복 요청 ID와 stale revision 거부, reset은 새 epoch로 이전 메시지 무효화. 원장은 앱 전용 user data directory; 위젯 위치·opacity·autostart는 별도 prefs. 기존 schema 8 백업 parser는 migration 포함 재사용, native IPC에서 크기와 발신자 재검사. 파일 다이얼로그는 main 전용, 임의 경로 API 금지.

초 단위 시계는 기준 시각/종료 시각과 상태 스냅숏을 보내고 visible today widget만 표시 갱신, 날짜/분 이벤트별로 계산 캐시를 무효화한다. 숨김/최소화/잠금/절전 시 animation 정지, 복귀 시 실제 시각으로 재계산; 프레임 적체 재생 없음. 배지, 사운드, 진화/부화, 방문 기록은 controller 단 한 번. 다중 WebView별 프로세스 오버헤드 측정, 보이지 않는 창은 destroy 또는 sleep. 8개를 동시에 띄울 수 있게 하되 기본은 0개, 추천은 오늘·연가·호봉이 최대 3개. 저사양용 한 창 안의 위젯 묶음 모드 별도. 창 좌표는 monitor ID + DIP 크기 + 물리 위치/anchor를 저장, DPI 및 작업영역 변환 후 clamp, 음수 좌표/모니터 분리/해상도 변화에도 복구. 모니터 선택은 저장된 ID 없으면 주 모니터, monitor work area는 신뢰된 host 조회.

## 4. UX 계약

- 홈 8개 패널 제목줄의 분리 아이콘(앱만), 분리 후 원본은 남김/숨김 선택, 중복 창 대신 기존 창 focus. 각 위젯에서 크기, 이동, 잠금, 항상 위, 배경 불투명도(20~100%, 텍스트 유지), 창 전체 불투명도(검증 시에만 40~100%), 클릭 통과, 홈으로 되돌리기. 상태창은 전체 패널과 캐릭터만 독립 모드로 구분. 설정 변경 즉시 미리보기/취소; 지원하지 않는 OS 옵션 비활성·이유 설명. 상단 고정은 다른 일반 창 위이며 보안 데스크톱·잠금 화면·독점 전체화면 위 보장 금지.
- 클릭 통과 기본 off; 위젯 안에서 해제할 수 없는 상태에 앞서 tray의 모든 위젯 복구와 등록에 성공한 단축키를 검증, 실패하면 활성화 거부. tray에서 모두 숨기기/복원/클릭 통과 해제/배치 초기화/종료. 크래시/재시작 시 click-through off, topmost는 사용자 설정만 복원. 절전·잠금·발표 시 전체 숨김/금액 가리기, 기본 위젯에는 임용일/이름/금액/연가 상세 미노출. 화면 캡처 완전 차단은 약속하지 않음.
- 트레이 상주 및 Windows 로그인 자동 실행은 별도 opt-in, 해제/삭제 가능. 종료와 창 닫기 명확히 구분. admin 권한이나 시스템 서비스 불필요, 작업 관리자 정상 종료 가능. 키보드 조작/포커스/대비/큰 글자/감소 모션 지원. 다른 앱 입력 제어·키로깅·화면 감시 없음.
- 캐릭터는 기존 48x48 자산, 선택형 성격·낮은 빈도(기존 90~240초 자율 몸짓 기반), 사용자 명시 교감·둥지 연결. 화면 가장자리/작업영역 안에만 이동, 전체화면/잠금/감소 모션에서는 멈추고 조작 중 방해하지 않음. 캐릭터와 업무 앱 내용 사이의 감지/자동화는 요구하지 않는다. 놓아두어도 불이익 없음.

## 5. 배포·이전·보안

Windows 11 x64 우선, Windows 10은 기관에서 지원 중인 OS/ESU 및 WebView2 환경 별도 확인 후만 지원 표기, ARM64 별도 검증. 설치본은 표준 NSIS/MSI 사용자 설치 가능성/관리자 정책 시험; 이미 설치된 Evergreen 사용 경량본과 오프라인 WebView2 standalone 포함본을 구별. fixed runtime은 패치 책임이 커 예외로만. 크기 수치는 실측 전 미제시. 코드 서명/타임스탬프, SBOM/라이선스, SHA-256, 릴리스 manifest(commit, version, schema, arch, signer, hash), 공급망 lockfile, CI build provenance. 웹 다운로드 버튼은 검증 완료된 GitHub Release의 공개 아티팩트를 사용자가 명시적으로 선택하는 방식; 사이트에서 무단 설치/실행/외부 조회 없음. 오프라인 앱 업데이트는 검증된 패키지 수동 반입(온라인 자동 업데이트 기본 off). 제품 버전 분리/호환 기록 유지, 업무망 HTML은 기존처럼 계속 제공. 기관 승인·AppLocker/WDAC/백신 정책 우회 금지; 설치 불가 시 기존 웹 유지.

웹과 설치 앱의 origin/storage는 자동 공유되지 않는다. 기존 임용정보 백업을 사용자 직접 export/import하고 스키마·버전·크기·미리보기·기존 정본 보호/undo·동등 계산 검증. 현재 도감과 놀이 점수는 기기 편의라 백업에 빠진다는 사실을 표시. 향후 선택적 외형/기념 도감 이전 파일은 별도 버전/allowlist/크기 제한, HR 원장이나 장치 좌표 포함 금지, 본인의 선택만 허용. 양쪽 실시간 동기화/클라우드 계정/브라우저 프로필 스캔/자동 복사 금지. 이관 전후 원장 해시 비교와 구형/미래/손상/중복/취소/저장 차단 시험.

공통 기본: local packaged content only, navigation/new window/remote IPC 거부, default deny, host 명령 allowlist, labels spoofing 방지, CSP를 데스크톱 전용으로 별도 작성(필요한 내부 IPC origin만, 외부 네트워크 0). Tauri capabilities는 창별 최소 권한; 사용자 정의 명령 자체에도 trusted context/label 및 범위 검증. 임의 shell/fs/http/registry/스크립트 실행 금지. 로그/크래시 보고서에는 실제 급여·임용·연가/토큰 미기록. 저장은 사용자 디렉터리 ACL과 OS 계정 보호, 암호화 추가 시 DPAPI 등 사용자 단위 키 관리·복구/백업 요구 별도 연구. 네트워크 차단 시험, OS WebView2 자체 업데이트 트래픽은 앱 데이터 요청과 구분.

미래 업무 동반자/호봉월드 호환: 제품·origin·설치·권한·정본 독립 유지. 기존 외형 계약 연구의 allowlist 기반 형태/색/소품 등 외형만 별도 버전/명시 import/export. 업무 앱 제어, 문서, 업무 이력, 급여, 직급 실수치, 임용일, 연가, 장치 좌표 및 저장 경로 교환 금지. 추후 로컬 IPC가 필요해도 사용자 opt-in, OS 사용자 ACL, 상대 앱 확인, 제한된 메시지, replay/버전/폐기/거부 시험, 자동 발견/서버 포트 열기 금지. 상대 제품이 없어도 기능 완전 동작.

## 6. 실행한 순수 모델 실험과 RSI 반증

동반 Python 3 표준 라이브러리 스크립트 `desktop-widget-model-2026-12-04.py`를 실행했다. bounds 10,000(4 작업영역 × 4 DPI × 5^4 위치/크기), commands 768(3 역할 × 4 명령 × 4^2 revision × 2 권한 × 2 저장결과), competing writes 45: 모두 단언 통과. 가중치 민감도 산술은 §2. 합계 10,813개 합성 케이스. 사전 제안 모델이지 실제 Rust/IPC/Windows 구현 검증이 아님. bounds 입력은 정수 양의 크기/정상 work area만, NaN/overflow/invalid monitor는 PoC에서 parser 거부 테스트. 역할은 trusted host가 제공한다고 가정, 실제 인증/원자성/보안 공격 검증 아님. 단일 큐가 없으면 두 창이 같은 revision에서 모두 저장 성공으로 판정해 유실 가능. 실패 모델에서 저장되지 않은 상태를 saved로 표시하지 않음.

RSI 반증: (1) 기존 App 재사용 무조건 복제 → 여러 창 부작용 및 stale write → controller/조회 전용 projection; (2) 투명 배경이면 전체 opacity 가능 → WebView2 alpha 제한 → 별개 게이트/대체 경로; (3) 항상 위이면 모든 화면 덮기 → OS 보안 경계 → 정상 창 범위 한정; (4) click-through로 아무 조작 불가 → tray/hotkey fail-safe; (5) 기존 웹에 wrapper만 추가 → postbuild 금지/IPC CSP 충돌 → 별도 빌드; (6) 웹 data 자동 이전 → origin 불일치와 기존 prefs 누락 → 명시 파일 이전; (7) Tauri가 무조건 가볍다 → multi-webview 실측 및 가중치 민감도 필요. (8) 기기 편의 저장 실패 방치 → 운영 로그 실제 유실 재현 → 먼저 P0.

## 7. 구현 승인 전 Windows PoC 게이트

연구용 별도 가지/디렉터리에서 가짜 자료만 사용, 배포 금지. 세 스택 동일 8개 패널 스냅숏/48px sprite/폰트/1초 시계/동일 OS 해상도, 3회 warm + 5회 측정, idle 10분 및 절전 복귀. 실제 Windows 11 x64 8GB RAM(업무 PC 저사양 기준 제안), 100/125/150/200% DPI, 듀얼/음수 좌표, 최소 1대 기관 승인 환경. GitHub Windows runner에서 빌드/단위/IPC smoke는 가능해도 실제 DWM·입력/로그인/다중 모니터/기관 정책 실측 대체 불가.

- G0: 기존 운영 코어의 P0 prefs 저장 차단 회귀 해결, 웹 단일 HTML 0 외부 요청 및 3 엔진 CI 그대로. 제품 파일이 섞이지 않는 separate build 및 기존 backup parser 검증.
- G1: Tauri 최소 1 dashboard+2 widget+sprite 창, 독립 topmost, opacity 40/70/100%, 배경 alpha, 클릭 통과 및 underlying test app 클릭 전달, tray/hotkey 복구, 20회 반복/크래시/재시작. 화면 이동·DPI·전체화면·잠금 테스트. 두 투명 모드를 별도 검증. 미지원 시 CSS 배경 모드만 표시하고 필수 창 opacity 요구는 Electron 동일 시험으로 전환, 네이티브 helper는 결합 실측.
- G2: 모든 8개 패널 + main + sprite(기본 최대 3개만 켜짐), 100회 open/close, 숨김/백그라운드, 30분 부하. 제안 목표: app process-tree private working set 중앙값(main+3+sprite) ≤250 MiB, 8개 ≤500 MiB, idle 평균 CPU ≤1% 전체 논리 CPU 기준 및 p95 ≤3%, cold main p95 ≤3s, 새 widget p95 ≤500ms, 메모리 잔류 증가 ≤20 MiB(100회 종료 후 안정화). shared runtime/OS baseline 기록, private working set/commit 및 시스템 총 증가량 모두 보고. 타깃 미달 시 1초 tick 공유/묶음 창/가벼운 native overlay 먼저 개선, Electron/Native 같은 조건 비교. 수치는 측정 전 임시 승인 기준이지 성능 주장 아님.
- G3: 10,000 serialized command race 및 crash recovery, stale/unknown/unauthorized IPC 거부, 실제 Windows 파일 원자 교체, 쓰기 차단에서 unsaved 표시/초안 보존, 새 기기/구형 및 미래 백업 검증. widget projection의 민감정보 누출 0, host command 역할 spoof 테스트, 실제 offline/deny network 관찰. 보안/접근성 실패는 탈락.
- G4: 온라인 경량본/오프라인 설치본 깨끗한 VM/표준 계정 설치·업데이트·제거, 사용자 데이터 보존/삭제 선택, 서명·해시·SBOM, 기관 승인/오프라인 정책, WebView2 패치 경로, 트레이 복구, 창 설정 복원. 실제 다운로드/아티팩트 검증 후만 공개. 사용자 승인 및 비교 결과 ADR 확정 후에만 제품 코드 착수.

현재 단계: 공식 API/코드 감사/순수 모델 완료, 실제 Windows GUI, Tauri/Electron 빌드, 프로세스 자원 실측, 설치 파일, 기관 환경 검증 미실시. 정식 구현 승인 게이트 미충족. 연구 PR만 제출한다.

## 공식 자료 (2026-12-04 확인)

- Tauri WebviewWindow: <https://v2.tauri.app/reference/javascript/api/namespacewebviewwindow/>
- Tauri Windows installer: <https://v2.tauri.app/distribute/windows-installer/>
- Tauri WebView versions: <https://v2.tauri.app/reference/webview-versions/>
- Tauri capabilities: <https://v2.tauri.app/security/capabilities/>
- Tauri tray: <https://v2.tauri.app/learn/system-tray/>
- Tauri autostart: <https://v2.tauri.app/plugin/autostart/>
- Tauri single instance: <https://v2.tauri.app/plugin/single-instance/>
- Tauri plugins: <https://v2.tauri.app/plugin/>
- Electron BrowserWindow: <https://www.electronjs.org/docs/latest/api/browser-window>
- Electron security: <https://www.electronjs.org/docs/latest/tutorial/security/>
- Electron window interaction: <https://www.electronjs.org/docs/latest/tutorial/custom-window-interactions>
- Microsoft WebView2 alpha: <https://learn.microsoft.com/en-us/microsoft-edge/webview2/reference/win32/icorewebview2controller2>
- Microsoft WebView2 deployment: <https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution>
- Microsoft WPF WebView2: <https://learn.microsoft.com/en-us/microsoft-edge/webview2/platforms/wpf>
- Microsoft layered window: <https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setlayeredwindowattributes>
- Microsoft window features: <https://learn.microsoft.com/en-us/windows/win32/winmsg/window-features>
- MDN Document PiP: <https://developer.mozilla.org/en-US/docs/Web/API/Document_Picture-in-Picture_API>
