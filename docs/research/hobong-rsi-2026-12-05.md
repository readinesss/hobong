# 배포 후 RSI — 운영 커밋 `fb68c1e` (2026-12-05)

## 범위와 가정

- 소유자가 "모두 권장하는 방식으로 하고 전체 RSI 진행"을 요청했다. 이 저장소에서 RSI는 [IDS/RSI 독립 검토](ids-rsi-2026-12-03.md)의 방식이다. Identify → Design → Solve → 검증 순서로 보고, 스스로 세운 결론도 반증해 본다. [둥지 RSI 2차](hobong-nest-rsi2-2026-12-04.md)의 규칙에 따라 운영 커밋을 먼저 확인했다. 이 문서는 그 해석에 따른 기록이다.
- 기준은 기본 브랜치 `claude/amazing-fermi-4esv6q` 의 `fb68c1e`(PR #106 병합)다. 확인 환경은 Linux, Node 22, 로컬 Chromium이다. Firefox·WebKit 결과는 GitHub Actions 기록에서 읽었다.
- 권장안 D2~D5와 남은 PLAN 과제를 함께 처리했다. 근거는 [전체 검토](../REVIEW-2026-12-05.md)와 [PLAN 방향 재설정](../PLAN.md#방향-재설정-2026-12-05-전체-검토)에 있다.

## 1. 운영 확인

`fb68c1e` 의 CI(실행 47482687875), CodeQL, Pages 배포(실행 47484231306)가 모두 성공했다. 배포는 같은 커밋의 CI가 올린 결과물을 그대로 올린다. 로컬 `npm run verify` 도 통과했다. 단위 테스트 1,938개, 빌드 1,941.8 KiB(예산 2,048 KiB)다. `npm run rules:check` 는 "손볼 것이 없습니다"였다.

## 2. 축별 검토

**브라우저·코드.** 남은 간헐 실패를 다시 봤다. mobile-safari `minigame.spec.ts:56` 은 끝난 판 뒤 프레임 수가 8이어서 재시도로만 통과했다. 실패한 판만 15초로 가장 일찍 끝났다는 점이 단서였다. 그래서 판이 끝난 직후의 연출을 의심했다. 하지만 놀이판 연출은 0.65초 안에 끝나므로 원인이 아니었다. 8프레임은 홈 무대 시차(`parallax.ts`)가 포인터 사건 하나마다 도는 0.12초와 정확히 맞는다. 시차는 움직임 줄이기·터치처럼 층이 움직이지 않을 때도 포인터 사건마다 깨어났다. WebKit 은 화면이 바뀐 뒤 제 시간에 합성 포인터 사건을 보낸다. 그 사건이 프레임을 세는 구간에 들어오면 실패했다. 시험이 세는 구간 안에서 같은 칸 위로 포인터를 움직이게 바꿨다. 그러자 수정 전 코드는 Chromium 에서도 8·9프레임으로 매번 실패했다. 수정은 시차가 마우스를 따라가거나 가운데로 돌아올 것이 있을 때만 깨어나게 한 것이다(`632273f`). 수정 뒤 3회 반복 통과했다. 이 원인은 시험 문제가 아니라 제품의 낭비이기도 했다. 움직임 줄이기 사용자와 휴대폰에서 쓸데없는 프레임을 돌렸다.

**계산·법령.** 공무직·인턴·근로자 생활 모드의 근로기준법 참고 계산 5종(가산임금·주휴수당·법정 연차·퇴직금·근로자 4대 보험)은 규정 데이터·원문 대조 체계(`data/<연도>.json` → `docs/sources/`, `rules:check`) 밖에 있다. 권장안 D2대로 화면에서는 '준비 중' 안내로 바꿨다(`14b0ac9`). 계산 모듈과 단위 테스트는 남겼다. 원문 대조를 갖추면 `LABOR_REFERENCE_READY` 하나로 다시 켠다. 계산기 화면이 빌드에서 빠져 단일 HTML 이 1,928.1 KiB로 줄었다.

**보안·개인정보.** 새 외형 계약(W0-05)은 형태·색·장식·소품의 열거값만 담는다. 단위 테스트가 호봉·임용일·닉네임·직렬·직급 감시값 0건과 숫자가 version 의 1 하나뿐임을 확인한다. 검증기는 8 KiB 초과, BOM, 원문 중복 키(이스케이프 포함), 깊은 중첩, 배열, `__proto__`·`constructor`, 알 수 없는 키·버전·값을 거절하고 받은 객체를 쓰지 않는다. 새 저장 키 `hobong.appearance.v1` 은 데이터에서 다시 만들 수 있어 패키지·복구 보관본에 넣지 않는다. 모두 지우기에 함께 지운다. 이렇게 AGENTS의 '새 키를 만들 때 정할 것'을 같은 변경에서 정했다. 외부 요청 0건은 e2e로 다시 확인했다.

**경량화.** 콘텐츠 데이터(W0-09)와 외형 계약을 더하고 계산기 화면을 빼서 1,930.8 KiB다. 예산 안이다.

**UX·게이미피케이션.** 화면 변화는 셋이다. 생활 모드의 계산기 자리에 '준비 중' 안내가 들어갔다. 설정 > 호봉이 꾸미기에 '외형 파일 내보내기'가 생겼다. 바람의 둥지 도착 문구를 해요체로 고쳤다. 콘텐츠 문구 규칙(해요체·길이·금지어)은 이제 데이터 검증기가 지킨다.

## 3. 결정 적용

- **D2·D3.** 위의 '준비 중'(`14b0ac9`)과 위젯 보류(`b9aeca6`)다. `widget-build.yml` 은 손으로만 돈다. 사라진 통합 가지를 가리키던 push 트리거도 없앴다.
- **D4.** 기획 PR 9개(#70~#74·#76·#86·#88·#90)의 연구 문서·모델 27개를 원문 그대로 `docs/research/` 로 옮겼다(`7b04e9a`). 결론은 이미 `docs/world/`·D2·D3에 반영돼 있다. 이 변경을 병합한 뒤 그 PR들과 #82(이미 병합된 내용)를 닫는다. 이어서 아래 표의 끝난 가지 93개를 지운다. AGENTS의 '진단 가지는 끝나면 지운다'를 적용하는 것이다. 지운 가지는 표의 커밋으로 되살릴 수 있다(`gh api repos/readinesss/hobong/git/refs -f ref=refs/heads/<가지> -f sha=<커밋>`). 진단 가지의 커밋은 진단 워크플로 파일 하나만 더한 것이 대부분이라, 되살리지 못해도 잃는 내용이 없다. 실행 기록은 Actions에 남는다. 기획 PR의 가지는 PR 화면의 'Restore branch'로도 되살린다. dependabot 가지(#54)는 dependabot 이 관리하므로 두었다. 기본 브랜치 이름을 `main` 으로 바꾸는 일도 병합 뒤에 한다. 브랜치 보호는 이 세션의 권한으로 설정할 수 없어(403) 소유자에게 남는다.
- **D5.** 첫 릴리스 태그는 병합한 초록 커밋에 붙인다. 라이선스는 어떤 권리를 내줄지 정하는 법적 선택이다. 그래서 종류를 대신 고르지 않았다(#9).

## 4. 호봉월드 과제

M0의 독립 과제 W0-09(콘텐츠 데이터, `f4a979d`)와 W0-05(외형 계약 v1, `e55c2d7`)를 끝냈다. W0-02(월드 저장을 키 하나로)는 사용자 저장 형식을 옮기는 일이라 따로 PR 하나로 하도록 남겼다. 지금 시작할 수 있는 과제는 그것 하나다(`npm run world:tasks`). 두 과제를 한 PR에 묶은 것은 '과제 하나에 PR 하나' 규칙과 다르다. #52에 이유를 적었다. 3엔진 CI 대기를 한 번으로 줄이려는 것이다. 카드별 커밋은 나눴다.

## 5. 반증과 남은 판단

- 시차 수정이 마우스 사용자의 시차를 망가뜨리지 않는지 확인했다. `feel.spec.ts` 의 시차 시험(마우스 반대쪽으로 정수 px, 놓으면 가운데로)이 통과한다.
- '준비 중'은 기능을 줄이는 결정이다. 근로자에게 쓸모 있던 참고 계산이 사라진다는 비용이 있다. 소유자가 권장안을 채택했으므로 적용했고, 되돌리기는 상수 하나다.
- 외형 DTO 의 성장 형태는 근속을 짐작하게 할 수 있다. WD-003이 같은 사람·같은 기기 안에서만 오간다는 조건으로 받아들였다. 외형 파일을 다른 사람에게 보내는 것은 사용자의 선택이다.
- 남은 PLAN 과제: P1-1(홈 첫 화면), P1-2(이어하기 파일 하나로, W0-02와 함께), P1-4의 #48·#49·#50·#53, P0-3(2027년 전환, 공포 대기).

## 부록: 병합 뒤 지울 가지

| 가지 | 커밋 | 까닭 |
|---|---|---|
| `codex/chatgpt-core-implementation-20261204` | `a87a6c75a1f438a2ef4475770847be859d225fbd` | 병합됨 |
| `codex/chatgpt-hobong-world-v0.1` | `46c55bb4f658172d301952d681cae187d68c46f1` | 병합됨 |
| `codex/chatgpt-ids-integrate-20261203` | `ef9d6c6ac48a467ba04c547b9ee65774f81316b4` | 병합됨 |
| `codex/chatgpt-ids-rsi-20261203` | `80e96d8d44597833fdfd13d7641b4af50b158c04` | 병합됨 |
| `codex/chatgpt-ids-rsi2-20261203` | `bc66c921ab33df880d1c2a2c2edbb8905db12b4b` | 병합됨 |
| `codex/chatgpt-ids-rsi3-20261203` | `7073db67b6b115757d699710e3fc398b86a5d097` | 병합됨 |
| `codex/chatgpt-nest-p1-p2-20261204` | `43ed2253aa0a389622b82d96a6f56d981a92cdd3` | 병합됨 |
| `codex/chatgpt-nest-rsi2-20261204` | `e0f978d1241f0df9ee0147d7fd04cdc34d4b2800` | 병합됨 |
| `codex/chatgpt-release-candidate-20261204` | `7929efec04e0b3a16b82c62da02d1e171c13aa2f` | 병합됨 |
| `codex/chatgpt-ux-stability-rsi-20261204` | `e9e537f30d2a400b054bf1f057505b918c3fadfd` | 병합됨 |
| `codex/integrated-release-20261204` | `31d6f5da2b86f0db10fa483748561b3a5ac02174` | 병합됨 |
| `codex/leave-display-home-layout-20261203` | `484bee188a917ab942ab295d9f0298494202e535` | 병합됨 |
| `codex/leave-promotion-handoff` | `ff4f73c1509c20daa5437838b4b1387109642ed5` | 병합됨 |
| `codex/production-prefs-pixel-20261204` | `05063372f0f1b09e9b9966e8411f2709df077302` | 병합됨 |
| `codex/regression-v013-hotfix` | `c36563d11b2dea19b6a217f733d7c08f96ceff15` | 병합됨 |
| `codex/uiux-entry-navigation-rsi` | `44688eca171ac82727785136ddfe41c84e0df937` | 병합됨 |
| `codex/user-ux-leave-senior-20261203` | `2990698ff9a7dccead4d890934ae8ada9e11ac48` | 병합됨 |
| `codex/world-camera-relative-controls` | `3c2c73c99ae2380a0e3079048d40085197e46705` | 병합됨 |
| `codex/world-living-v09` | `5544e07c28988a212ff421c583cc1280bacbbe65` | 병합됨 |
| `codex/world-playability-v04` | `934e935563e8b3b3052a1442fd1de39fd02367b2` | 병합됨 |
| `codex/world-v10-playability` | `483a7b61d41194d6bb351f01be09dc32a2ccf612` | 병합됨 |
| `codex/world-v13-immersive` | `bfff57b336129db4a1cc0ecf97b6d972a393a46e` | 병합됨 |
| `codex/chatgpt-live-verify-20261204` | `e4d50676480b625bd985f143282ccd53dc862132` | 진단(.github/workflows/live-release-diagnostic.yml,scripts/live-release-smoke.mjs) |
| `codex/chatgpt-nest-format-diagnostic-20261204` | `c35cdc38f74364bdf698f663b0d97124597d9d21` | 진단(package.json) |
| `codex/chatgpt-webkit-clock-probe-20261204` | `7ff2e432f2e764f1d07d969ca860ba473cfd7ad0` | 진단(playwright.config.ts,tests/e2e/minigame.spec.ts) |
| `codex/diagnostic-accessibility-allocation-eaf4cb9` | `b5a6f617fc8a9d9adf1d4e123a529684c5b1568e` | 진단(.github/workflows/diagnostic-accessibility-allocation.yml) |
| `codex/diagnostic-album-insurance-94c9017` | `83ace73fbbb5fe1f94252c1e6ca5cdb7f555ed56` | 진단(.github/workflows/diagnostic-album-insurance.yml) |
| `codex/diagnostic-family-growth-b835935` | `3fd0aee3178de2a2bc21c0a6e9a5999dea7d19d3` | 진단(.github/workflows/diagnostic-family-growth.yml) |
| `codex/diagnostic-first-meeting-6b605ff` | `ed4db4f28489b592d9568dbd5bbebfecf2a3fe3c` | 진단(.github/workflows/diagnostic-first-meeting.yml) |
| `codex/diagnostic-format-e3fad31` | `e67b8a049251d8981f389f0f42cd04c3fff5488a` | 진단(.github/workflows/diagnostic-format.yml) |
| `codex/diagnostic-independent-life-6d464d3` | `0a741c67a291a0fc86d2e4e13e3df2b8f44ea3ba` | 진단(.github/workflows/diagnostic-independent-life.yml) |
| `codex/diagnostic-lineage-career-ef17509` | `0aafac18556bf4adb6a7ee835404ad5d7ac57d9d` | 진단(.github/workflows/diagnostic-lineage-career.yml) |
| `codex/diagnostic-meeting-extension-d65ff6c` | `6e2632fb827eb6a59490a47ed559d19a9a7463b2` | 진단(.github/workflows/diagnostic-meeting-extension.yml) |
| `codex/diagnostic-memory-personality-658fe06` | `97ce5aa9f7f2efbc3b003e2046b7b3779e8caecd` | 진단(.github/workflows/diagnostic-memory-personality.yml) |
| `codex/diagnostic-military-worker-8608774` | `2d3cbfba9b622831d6371ef8c83db3f1934b4c44` | 진단(.github/workflows/diagnostic-military-worker.yml) |
| `codex/diagnostic-mouse-games-6ebc5ff` | `d3eabf85b6e7e55c85c4e91359c664c39b4c5638` | 진단(.github/workflows/diagnostic-mouse-games.yml) |
| `codex/diagnostic-part-time-7a9ed36` | `3408597c1514eab9e4f062651479d33b67a5e9b6` | 진단(.github/workflows/diagnostic-part-time.yml) |
| `codex/diagnostic-play-style-439f709` | `b91106830af05654cb210922cdfbd0eefe3c2b41` | 진단(.github/workflows/diagnostic-play-style.yml) |
| `codex/diagnostic-release-31d6f5d` | `8449aff6656a120fe6bdc8d869e53090ecd14575` | 진단(.github/workflows/diagnostic-release-ux.yml) |
| `codex/diagnostic-release-gates-1addda9` | `b2efea4e791e41c74db87d77d3a2b2964dabf9fc` | 진단(.github/workflows/diagnostic-release-gates.yml) |
| `codex/diagnostic-rig-v08-1a5595d` | `17065fc3aea19fa7411d74b0a5fba65e02d1d683` | 진단(.github/workflows/world-gpu-diagnostic.yml) |
| `codex/diagnostic-rig-v08-e52416b` | `ce6c063f533d4ad64e69b9d7145ec9857dd81636` | 진단(.github/workflows/world-gpu-diagnostic.yml) |
| `codex/diagnostic-single-companion-701c377` | `cb219a7e83b215115bbe6cf64b12c8d1e7e42441` | 진단(.github/workflows/diagnostic-single-companion.yml) |
| `codex/diagnostic-trait-severance-2a040a4` | `99c6d77b7561cc3de78d73f2d48b86fdc7293b25` | 진단(.github/workflows/diagnostic-trait-severance.yml) |
| `codex/diagnostic-ux-contact-b248b17` | `15bb923286e13b4744ae13a59c1210b6225adb36` | 진단(.github/workflows/diagnostic-ux-contact.yml) |
| `codex/diagnostic-ux-fix-8b981a7` | `f6d5e87835499f18b80944745e0e3945280c451c` | 진단(.github/workflows/diagnostic-ux-fix.yml) |
| `codex/diagnostic-ux-rsi-bd8e322` | `4bed6f2d0b30bfae4670e18b03cce20f145551cc` | 진단(.github/workflows/ux-rsi-diagnostic.yml) |
| `codex/diagnostic-v013-regression-6c67799` | `f3ab343a97ba81db2667b5ad65f10db272b17555` | 진단(.github/workflows/regression-v013.yml) |
| `codex/diagnostic-v013-regression-c36563d` | `bc354685327c2bd215cf1aa805bf77f7dcd770fe` | 진단(.github/workflows/regression-v013.yml) |
| `codex/diagnostic-worker-430bdb3` | `963457f1da91c51cfe849038bfb1db87db4e99c6` | 진단(.github/workflows/diagnostic-worker.yml) |
| `codex/diagnostic-worker-benefits-b7d0685` | `76767b04c7f78dab7ac71dd1c4a1bb5e5b0473a8` | 진단(.github/workflows/diagnostic-worker-benefits.yml) |
| `codex/diagnostic-world-camera-relative-91d9ecd` | `77b59e5f065ebd969ddf1f9374afc4eb6379c220` | 진단(.github/workflows/world-gpu-diagnostic.yml) |
| `codex/diagnostic-world-camera-webkit-ba4c375` | `e0a01db9ac2c598e1bb0e4174853de9c0d270f26` | 진단(.github/workflows/world-camera-webkit.yml) |
| `codex/diagnostic-world-fullscreen-2757e15` | `38ad4e448cf8e79710524d37409ec39ab108d972` | 진단(.github/workflows/world-gpu-diagnostic.yml) |
| `codex/diagnostic-world-fullscreen-483a7b6` | `f50ab9711fcea539ed3454305fffda311e094c97` | 진단(.github/workflows/world-gpu-diagnostic.yml) |
| `codex/diagnostic-world-fullscreen-c676f79` | `423fb006761a044069c087bfcb97db8f387afe44` | 진단(.github/workflows/world-gpu-diagnostic.yml) |
| `codex/diagnostic-world-immersion-2563c64` | `9fae9e94179c5b9fb7e7022835b1dbf0ffab85eb` | 진단(.github/workflows/world-gpu-diagnostic.yml) |
| `codex/diagnostic-world-immersion-6c85e49` | `19755bfca5060ee686eddcce46527126356ac55d` | 진단(.github/workflows/world-gpu-diagnostic.yml) |
| `codex/diagnostic-world-rig-2a5005a` | `15c080a56108b527594cbfc717a3ef7929fae945` | 진단(.github/workflows/world-gpu-diagnostic.yml) |
| `codex/diagnostic-world-rig-b386645` | `c699f2f45e028e89ff37c0d947c9b8025af7ab79` | 진단(.github/workflows/world-gpu-diagnostic.yml) |
| `codex/diagnostic-world-v05-da91086` | `1b287a4847f0e87cd379360b0991a2017a9717bd` | 진단(.github/workflows/world-diagnostic.yml) |
| `codex/diagnostic-world-v05-final-d66ec7d` | `7ff553ee35489853f648a7d511509d394da045fe` | 진단(.github/workflows/world-gpu-diagnostic.yml) |
| `codex/diagnostic-world-v06-8131fb7` | `0272a3fe14b57b69aa059259295fd149c0991e39` | 진단(.github/workflows/world-gpu-diagnostic.yml) |
| `codex/diagnostic-world-v06-c45745a` | `89d5c39ebf4aea620cb09bb2ff4118e3ac9656b3` | 진단(.github/workflows/world-gpu-diagnostic.yml) |
| `codex/diagnostic-world-v09-64998fa` | `852d04037da246ee5170890f241abbe402dcfd49` | 진단(.github/workflows/world-gpu-diagnostic.yml) |
| `codex/diagnostic-world-v10-0c6f128` | `ec923f0c96dc5ec20a550772934b50159e3141e3` | 진단(.github/workflows/world-gpu-diagnostic.yml) |
| `codex/diagnostic-world-v10-3964665` | `134351babaa62259f7df85aa6308a70a6d855574` | 진단(.github/workflows/world-gpu-diagnostic.yml) |
| `codex/diagnostic-world-v13-9a8c125` | `871ea3b207b94af9926867619328339b2610c2c4` | 진단(.github/workflows/world-immersive-diagnostic.yml) |
| `codex/diagnostic-world-v13-bfff57b` | `04509ca6133f845dbea08c274dd7402634a7f343` | 진단(.github/workflows/world-immersive-diagnostic.yml) |
| `codex/diagnostic-world-webgl-a307b15` | `5e42e01c183b74ce2cd79fcd0e0059e605b0853b` | 진단(.github/workflows/world-gpu-diagnostic.yml) |
| `codex/home-layout-format-diagnostic-20261203` | `d73c6f460a78b32dec54ace22ea5d9ce90a5a0be` | 진단(package.json) |
| `codex/inclusive-work-diagnostic-20261204` | `a03f42a662202775d2e26a0647b333339a0567ef` | 진단(.github/workflows/inclusive-work-diagnostic.yml) |
| `codex/integrated-final-diagnostic-20261204` | `1c2fdf86052904478035626e7e034ca33d27793c` | 진단(.github/workflows/integrated-final-diagnostic.yml) |
| `codex/integrated-format-diagnostic-20261204` | `2452536fe0a829506bc380f7891b4a9bae1b03a4` | 진단(.github/workflows/integrated-diagnostic.yml) |
| `codex/integrated-ledger-diagnostic-20261204` | `422a6587ef14b7b31314b5e27f67a963007d467c` | 진단(.github/workflows/ledger-diagnostic.yml) |
| `codex/integrated-recovery-diagnostic-20261204` | `095ceb4662871de769afd2181012c195c749632d` | 진단(.github/workflows/recovery-diagnostic.yml) |
| `codex/integrated-recruitment-diagnostic-20261204` | `f9e2cc79e56bb30bb489dd239a255dbffc53e8d0` | 진단(.github/workflows/recruitment-diagnostic.yml) |
| `codex/integrated-rsi-next-diagnostic-20261204` | `f807c759790accbcc780a92674de9ecf34eddf65` | 진단(.github/workflows/companion-diagnostic.yml) |
| `codex/payroll-diagnostic-20261204` | `82bd71b07bc28088d0b643c5824b7ed71d36d496` | 진단(.github/workflows/payroll-diagnostic.yml) |
| `codex/payroll-final-diagnostic-20261204` | `d9e0ef9f84861c30ff84b34f1b2f474077e3c434` | 진단(.github/workflows/payroll-final-diagnostic.yml) |
| `codex/payroll-reference-diagnostic-20261204` | `360f6f71ee9bc9f5599c61ce3bc518ce08c809a3` | 진단(.github/workflows/payroll-reference-diagnostic.yml) |
| `codex/payroll-reference-diagnostic-20261204-2` | `02ff69746e20b8d1ea42de76eb2c8e9298682b16` | 진단(.github/workflows/payroll-reference-retest.yml) |
| `codex/security-audit-20261204` | `880e7c894c9ea3d61295ccd2df1da0d32c13a577` | 진단(.github/workflows/diagnostic-security-audit.yml) |
| `codex/tutorial-contact-diagnostic-20261204` | `d2644c686a7d1f07632fbfeebe14d728b3601e4c` | 진단(.github/workflows/tutorial-contact-diagnostic.yml) |
| `codex/hobong-world-research-20261204` | `b73b30062490060d272731a44979274d38823da3` | 기획 PR #70 |
| `codex/world-appearance-contract-20261204` | `3d533f85f54cd74ad51587bef8fd56dfc52dcac2` | 기획 PR #71 |
| `codex/appearance-rsi2-20261204` | `d427e2e7794a5e700ac325334f338724167019ae` | 기획 PR #72 |
| `codex/world-life-rsi3-20261204` | `f5a4994dacefb25b0d4598c18bb3833ca11b4545` | 기획 PR #73 |
| `codex/ecosystem-rsi4-world-20261204` | `b5fbb22dea9cc196d430a8376fceeb9c4a083cf8` | 기획 PR #74 |
| `codex/hobong-core-rsi1-20261204` | `efe3a545a290f94039b4c653e3f59d0a3346ca24` | 기획 PR #76 |
| `codex/desktop-widget-research-20261204` | `433f9ecffda33f57b0fe75c5c88ede4821f21870` | 기획 PR #86 |
| `codex/inclusive-career-research-20261204` | `057b80804aba9887255d484465d8db2f837494f8` | 기획 PR #88 |
| `codex/pixel-scene-rsi-20261204` | `994d45bb2a8a5a1c7b92f465ba97d030f8a0d445` | 기획 PR #90 |
