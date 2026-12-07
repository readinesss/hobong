<script lang="ts">
  import './app.css';
  import RegionPanel from './world/geo/RegionPanel.svelte';
  import { onMount, tick, untrack } from 'svelte';
  import { freshAchievements } from './lib/achievements.ts';
  import { anim } from './lib/app/anim.svelte.ts';
  import { theme } from './lib/app/theme.svelte.ts';
  import { clock } from './lib/app/clock.svelte.ts';
  import { life } from './lib/app/life.svelte.ts';
  import { bond } from './lib/character/life.ts';
  import { linkHaptics, setHapticsEnabled } from './lib/app/haptics.ts';
  import { nav, orderedTabs, type TabId } from './lib/app/nav.svelte.ts';
  import { app } from './lib/app/state.svelte.ts';
  import { view } from './lib/app/view.svelte.ts';
  import { worldLaunch } from './lib/app/world-launch.svelte.ts';
  import { worldEquipment } from './lib/app/world-equipment.svelte.ts';
  import { appearanceOf, serializeAppearance } from './world/appearance/contract.ts';
  import { syncAppearance } from './world/appearance/sync.ts';
  import type { Look } from './lib/character/look.ts';
  import { footerTarget, trackNameOf } from './lib/app/track.ts';
  import { formatKorean } from './lib/calc/date.ts';
  import { formatDuration } from './lib/calc/today.ts';
  import { prefs } from './lib/app/prefs.svelte.ts';
  import { hushSound, linkSound, syncSound, wakeSound } from './lib/app/sound.svelte.ts';
  import { disposeFx } from './lib/fx/core.ts';
  import { initBurst, setBurstEnabled } from './lib/fx/burst.ts';
  import { emitCue } from './lib/fx/cues.ts';
  import { initCursor, refreshCursor, setCursorEnabled } from './lib/fx/cursor.ts';
  import { initPress } from './lib/fx/press.ts';
  import { clearSparkles } from './lib/fx/sparkle.ts';
  import { initTooltip } from './lib/fx/tooltip.ts';
  import { departWorld } from './lib/fx/world-departure.ts';
  import { playTransition } from './lib/fx/transition.ts';
  import type { SoundSettings } from './lib/store/schema.ts';
  import './assets/cursor.css';
  import Icon from './lib/ui/Icon.svelte';
  import Toasts from './lib/ui/Toasts.svelte';
  import Badges from './screens/Badges.svelte';
  import CardMaker from './screens/CardMaker.svelte';
  import Celebration from './screens/Celebration.svelte';
  import Home from './screens/Home.svelte';
  import WorldDialog from './screens/home/WorldDialog.svelte';
  import Leave from './screens/Leave.svelte';
  import Notices from './screens/Notices.svelte';
  import Settings from './screens/Settings.svelte';
  import Welcome from './screens/Welcome.svelte';
  import TutorialDialog from './screens/onboarding/TutorialDialog.svelte';
  import WelcomeBack from './screens/WelcomeBack.svelte';
  import DeveloperContact from './screens/settings/DeveloperContact.svelte';

  let contactOpen = $state(false);
  let contactTrigger: HTMLButtonElement;
  let tutorialOpen = $state(false);
  let systemDark = $state(false);
  let systemReduced = $state(false);

  onMount(() => {
    app.init();
    const stopWorldEquipment = worldEquipment.start();
    // Migrate the default once, then retain an explicit user choice.
    try {
      const key = 'hobong.amount-privacy.v1';
      if (!localStorage.getItem(key)) {
        if (
          !app.data ||
          app.data.settings.hideAmounts ||
          app.updateSettings({ hideAmounts: true }, false)
        )
          localStorage.setItem(key, '1');
      }
    } catch {
      // Storage restrictions must not prevent startup.
    }
    clock.start();
    const startTab = () => prefs.value.startTab ?? 'home';
    nav.start(startTab, () => !!app.data);

    const dark = window.matchMedia('(prefers-color-scheme: dark)');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      systemDark = dark.matches;
      systemReduced = reduced.matches;
      anim.systemReduced = reduced.matches;
    };
    sync();
    dark.addEventListener('change', sync);
    reduced.addEventListener('change', sync);

    // 글자를 치는 동안에는 하단 탭을 숨겨, 화면 키보드 위로 탭이 올라와 입력란을 가리지 않게 한다.
    const isTyping = (el: EventTarget | null) =>
      el instanceof HTMLElement &&
      (el.tagName === 'TEXTAREA' ||
        (el.tagName === 'INPUT' &&
          !['checkbox', 'radio', 'file', 'button'].includes((el as HTMLInputElement).type)));
    let typingScroll: ReturnType<typeof setTimeout> | undefined;
    const cancelTypingScroll = () => clearTimeout(typingScroll);
    const onFocusIn = (event: FocusEvent) => {
      cancelTypingScroll();
      if (!isTyping(event.target)) return;
      document.documentElement.setAttribute('data-typing', '');
      const el = event.target as HTMLElement;
      // 말을 거는 첫 입력은 스스로 맞춘다(알 반응 도중에 화면이 뒤늦게 밀리지 않게: data-own-scroll)
      if (el.closest('[data-own-scroll]')) return;
      if (window.matchMedia('(max-width: 719px)').matches) {
        typingScroll = setTimeout(() => {
          if (document.activeElement === el)
            el.scrollIntoView({ block: 'center', behavior: 'instant' });
        }, 320);
      }
    };
    const onFocusOut = () => {
      cancelTypingScroll();
      setTimeout(() => {
        if (!isTyping(document.activeElement))
          document.documentElement.removeAttribute('data-typing');
      }, 60);
    };
    document.addEventListener('pointerdown', cancelTypingScroll, true);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);

    // 키보드: 현재 탭 순서대로 숫자 1~6 화면 전환
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (!app.data || document.documentElement.hasAttribute('data-modal')) return;
      const target = event.target;
      // 칸 안, 그리고 폼 안의 버튼 위에서도 숫자는 화면을 바꾸지 않는다: 칸을 건너 버튼에 닿은 채 이어 친 숫자가
      // 폼과 친 값을 버리고 다른 화면으로 넘기지 않게
      if (
        target instanceof HTMLElement &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.closest('form'))
      )
        return;
      const index = Number(event.key) - 1;
      const tab = orderedTabs(prefs.value.tabOrder)[index];
      if (Number.isInteger(index) && tab) {
        event.preventDefault();
        nav.go(tab.id);
      }
    };
    document.addEventListener('keydown', onKey);

    // 연출 신호(cue)에 진동·효과음을 얹는다. 화면은 신호만 낸다
    const unlinkHaptics = linkHaptics();
    const unlinkSound = linkSound();
    // 손맛(#25): ▶ 커서·누름·누를 때 조각·툴팁. 효과 층 하나에 얹고 공용 루프 하나로 돈다(src/lib/fx/core.ts)
    const stopFx = [initCursor(), initPress(), initBurst(), initTooltip()];

    return () => {
      stopWorldEquipment();
      for (const stop of stopFx) stop();
      unlinkSound();
      unlinkHaptics();
      // 효과 층·공용 루프·남은 조각을 거둔다
      clearSparkles();
      disposeFx();
      dark.removeEventListener('change', sync);
      reduced.removeEventListener('change', sync);
      cancelTypingScroll();
      document.removeEventListener('pointerdown', cancelTypingScroll, true);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      document.removeEventListener('keydown', onKey);
    };
  });

  // 테마(야근 모드)
  const dark = $derived.by(() => {
    const setting = app.data?.settings.theme ?? 'auto';
    return setting === 'dark' || (setting === 'auto' && systemDark);
  });
  $effect(() => {
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    theme.dark = dark;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', dark ? '#1a1c2c' : '#29366f');
  });

  // 움직임 줄이기
  const reduced = $derived(systemReduced || (app.data?.settings.reduceMotion ?? false));
  $effect(() => {
    if (reduced) document.documentElement.setAttribute('data-motion', 'reduced');
    else document.documentElement.removeAttribute('data-motion');
    anim.setReduced(reduced);
  });

  // 손맛(#25): 도트 커서(▶ 와 도트 마우스 포인터)·누를 때 조각. 첫 입력처럼 아직 설정이 없으면 기본값(켬)
  $effect(() => {
    const pointer = app.data?.settings.pointer ?? 'pixel';
    document.documentElement.setAttribute('data-cursor', pointer);
    setCursorEnabled(pointer === 'pixel');
  });
  $effect(() => {
    setBurstEnabled(app.data?.settings.sparkles ?? true);
  });

  // 소리(#24): 저장된 설정과 곡을 엔진에 넣는다. 기본은 모두 꺼짐이고, 꺼져 있으면 AudioContext 를 만들지 않는다
  const soundSettings = $derived(app.data?.settings.sound ?? null);
  const soundOn = $derived(!!soundSettings && (soundSettings.sfx || soundSettings.bgm));
  $effect(() => {
    syncSound(soundSettings, dark);
  });

  /** 머리줄의 소리 단추: 켜면 지난번에 켜 두었던 것(처음이면 효과음·배경음악 모두), 끄면 둘 다 끈다 */
  function toggleSound() {
    const current = app.data?.settings.sound;
    if (!current) return;
    if (current.sfx || current.bgm) {
      const next: SoundSettings = { ...current, sfx: false, bgm: false };
      if (!app.updateSettings({ sound: next }, false)) return;
      prefs.set({ soundMemo: { sfx: current.sfx, bgm: current.bgm } });
      hushSound(next);
    } else {
      const memo = prefs.soundMemo ?? { sfx: true, bgm: true };
      const next: SoundSettings = { ...current, ...memo };
      if (!app.updateSettings({ sound: next }, false)) return;
      // 이 누름 안에서 소리를 깨운다(브라우저는 사용자 누름 안에서 만든 소리만 낸다)
      wakeSound(next, dark);
    }
  }

  // 화면이 바뀌면(누른 탭·숫자 키·바로가기) 본문을 짧은 도트 디졸브로 드러내고 ▶ 자리를 다시 본다
  let shownTab: TabId | null = null;
  $effect(() => {
    const tab = nav.tab;
    const ready = !!app.data && !app.hatching;
    untrack(() => {
      if (ready && shownTab !== null && shownTab !== tab) playTransition(mainEl ?? null);
      shownTab = ready ? tab : null;
      refreshCursor();
    });
  });

  // 진동: 저장된 설정을 따른다. 첫 입력처럼 아직 설정이 없으면 켬(그 화면의 토글이 따로 끌 수 있다)
  $effect(() => {
    setHapticsEnabled(app.data?.settings.haptics ?? true);
  });

  // 방문 기록(출근 도장)과 복귀 정산
  $effect(() => {
    const today = clock.today;
    if (!app.data) return;
    untrack(() => app.recordVisit(today));
  });

  // 승급 연출
  $effect(() => {
    if (!app.data) return;
    const rank = view.profile.rank;
    const step = view.step;
    const form = view.formId;
    untrack(() => app.checkGrowth(rank, step, form));
  });

  // 승급·승진 연출이 닫히면 그동안 미뤄 둔 알림(새 배지·'내 정보를 고쳤어요')을 띄운다
  $effect(() => {
    if (app.celebration === null) untrack(() => app.releaseToasts());
  });

  // 외형 DTO 를 같은 출처의 호봉월드에 건넨다(W0-05). 기분·시간대는 담지 않아 값이 같으면 쓰지 않는다
  $effect(() => {
    if (!app.canWrite) return;
    const text = app.data ? serializeAppearance(appearanceOf(view.baseLook)) : null;
    untrack(() => syncAppearance(text));
  });

  // 도감 등록
  $effect(() => {
    if (!app.data) return;
    const formId = view.look.form.id;
    untrack(() => app.markFormSeen(formId));
  });

  // 홈이 아닌 화면으로 들어섰으면 차례 등장은 하지 않는다(나중에 홈을 열 때 뒤늦게 나오지 않게)
  $effect(() => {
    if (app.entrance !== null && !app.hatching && nav.tab !== 'home') app.clearEntrance();
  });

  // 업적: 새로 얻은 것을 기록하고 알린다. 알이 깨어나는 동안과 홈의 창들이 차례로 나타나는 동안에는 미뤘다가,
  // 등장이 끝나고 조금 뒤(BADGE_AFTER_ENTRANCE_MS)에 알린다(막 나타나는 화면을 알림이 덮지 않게).
  const BADGE_AFTER_ENTRANCE_MS = 1500;
  let badgeHeld = false;
  let badgeTimer: ReturnType<typeof setTimeout> | null = null;
  $effect(() => {
    if (!app.data || app.hatching) return;
    if (app.entrance !== null) {
      badgeHeld = true;
      return;
    }
    const earned = view.earned;
    untrack(() => {
      const stored = app.data?.achievements ?? {};
      const fresh = freshAchievements(stored, earned);
      const removed = Object.keys(stored).some((id) => !(id in earned));
      const wait = badgeHeld ? BADGE_AFTER_ENTRANCE_MS : 0;
      badgeHeld = false;
      if (fresh.length === 0 && !removed) return;
      // 다른 탭이 바꾼 저장본을 따라가느라 버렸으면 알리지 않는다(따라간 값으로 이 effect 가 다시 셈한다)
      if (!app.recordAchievements(earned)) {
        badgeHeld = wait > 0;
        return;
      }
      const announce = () => {
        badgeTimer = null;
        emitCue('badge');
        if (fresh.length > 3) {
          app.toast(
            `배지 ${fresh.length}개를 받았어요. 업적에서 확인해 보세요.`,
            'good',
            'icon-medal',
            5000,
          );
        } else {
          for (const id of fresh) {
            const badge = view.badges.find((b) => b.id === id);
            if (badge) app.toast(`새 배지: ${badge.title}`, 'good', badge.icon, 4500);
          }
        }
      };
      if (wait > 0) badgeTimer = setTimeout(announce, wait);
      else announce();
    });
  });
  onMount(() => () => {
    if (badgeTimer) clearTimeout(badgeTimer);
  });

  // 탭 제목: 보고 있는 화면 이름을 앞에 붙인다(첫 화면의 제목은 Welcome 이 정한다)
  const TAB_TITLES: Record<TabId, string> = {
    home: '호봉 — 공무원 상태창',
    leave: '연가 장부 · 호봉',
    badges: '업적 · 호봉',
    card: '카드 · 호봉',
    settings: '설정 · 호봉',
    world: '호봉월드 · 호봉',
  };
  $effect(() => {
    const data = app.data;
    if (!data || app.hatching) return;
    if (data.settings.tabTitle !== 'countdown') {
      document.title = TAB_TITLES[nav.tab];
      return;
    }
    const status = view.status;
    // 하루를 통째로 연가로 쉬는 날에는 퇴근 시각을 세지 않는다
    if (view.leave.todayHours >= view.careerRules.leave.units.hoursPerDay) {
      document.title = '연가 중 · 호봉';
    } else if (status.workday && status.secondsToEnd !== null) {
      document.title = `퇴근까지 ${formatDuration(status.secondsToEnd).slice(0, -3)} · 호봉`;
    } else {
      document.title = status.workday ? '오늘 근무 끝 · 호봉' : '쉬는 날 · 호봉';
    }
  });

  let mainEl = $state<HTMLElement>();
  let cancelWorldDeparture: (() => void) | undefined;
  let leavingForWorld = false;
  let worldArrival = $state(false);
  function go(tab: TabId) {
    if (tab === 'world' && leavingForWorld) return;
    cancelWorldDeparture?.();
    leavingForWorld = false;
    const navigate = (animated = false) => {
      leavingForWorld = false;
      worldArrival = tab === 'world' && animated;
      nav.go(tab);
      mainEl?.focus({ preventScroll: true });
    };
    if (tab === 'world' && nav.tab === 'home') {
      leavingForWorld = true;
      cancelWorldDeparture = departWorld(
        mainEl?.querySelector('#status .pet canvas') ?? null,
        view.look,
        navigate,
        () => {
          leavingForWorld = false;
        },
      );
    } else navigate();
  }
  onMount(() => () => cancelWorldDeparture?.());
  // The host alone may write an album memory; the standalone game never reads this store.
  function rememberWorldTravel(): string {
    life.load();
    if (life.status !== 'saved') return '생활 기록의 저장 상태를 먼저 확인해 주세요.';
    if (life.value.days.includes(clock.today))
      return '오늘의 교감은 이미 남겼어요. 여행은 계속 즐길 수 있어요.';
    const before = life.value;
    const next = bond(before, clock.today, 'play');
    return next !== before && life.set(next) && life.status === 'saved'
      ? '오늘의 여행을 호봉이 인생 앨범의 놀이 추억으로 남겼어요!'
      : '추억을 저장하지 못했어요.';
  }
  // 홈 상태창·생활 창에서 연 월드 창은 화면(탭)을 옮기면 닫는다. 예전에는 그 화면과 함께 사라졌다(W0-01).
  $effect(() => {
    void nav.tab;
    untrack(() => worldLaunch.close());
  });
</script>

<!-- 호봉월드 창은 여기 한 곳에서만 그린다(docs/world BACKLOG W0-01). 6번째 탭은 본문 자리에,
     홈·생활 창에서 연 것은 본문 밖 최상위에 대화상자로 연다. 다른 화면은 worldLaunch 로 요청만 한다. -->
{#snippet worldWindow(look: Look, arrival: boolean, standalone: boolean, onclose: () => void)}
  <WorldDialog {look} {arrival} {standalone} {onclose} onremember={rememberWorldTravel} />
{/snippet}

{#snippet contact()}
  <button
    type="button"
    class="btn contact-launch no-print"
    id="developer-contact"
    aria-label="개발자에게 문의"
    title="개발자에게 문의"
    onclick={(event) => {
      contactTrigger = event.currentTarget;
      contactTrigger.focus({ preventScroll: true });
      contactOpen = true;
    }}
  >
    <Icon name="icon-mail" /><span><span class="contact-prefix">개발자에게 </span>문의</span>
  </button>
{/snippet}

{#if !app.ready}
  <div class="boot" aria-hidden="true"></div>
{:else if !app.data || app.hatching}
  <!-- 알이 깨어나는 동안에는(데이터는 이미 저장됐다) 첫 입력 화면을 그대로 둔다 -->
  <Welcome {contact} />
  <Toasts />
{:else}
  <a
    class="skip btn primary"
    href="#main"
    onclick={(event) => {
      event.preventDefault();
      mainEl?.focus();
      mainEl?.scrollIntoView({ block: 'start' });
    }}
  >
    본문으로 건너뛰기
  </a>
  <div class="shell" class:entering={app.entrance !== null && !reduced}>
    <header class="top no-print">
      <div class="brand">
        <Icon name="icon-tiger" scale={2} />
        <div class="stack names">
          <h1>호봉</h1>
          <span class="cap sub">공무원 상태창</span>
        </div>
      </div>
      <div class="top-end">
        {@render contact()}
        <span class="tag gold basis" title="규정 데이터 기준 연도">
          {view.salary?.tableYear ?? view.rules.year}년 기준
        </span>
        <!-- 소리(#24): 기본 꺼짐. 누르면 그 누름 안에서 소리를 깨운다. 자세한 켜고 끄기·크기는 설정 > 소리 -->
        <button
          type="button"
          class="btn small ghost sound"
          id="sound-toggle"
          data-fx-quiet
          aria-pressed={soundOn}
          aria-label="소리"
          data-tip={soundOn ? '소리 끄기' : '소리 켜기'}
          onclick={toggleSound}
        >
          <Icon name={soundOn ? 'icon-sound-on' : 'icon-sound-off'} scale={2} />
          <span class="sound-label">{soundOn ? '소리 켬' : '소리 끔'}</span>
        </button>
      </div>
    </header>

    <nav class="tabs no-print" aria-label="화면 이동">
      <ul>
        {#each orderedTabs(prefs.value.tabOrder) as tab, i (tab.id)}
          <li>
            <a
              href="#{tab.id}"
              class="tab"
              aria-current={nav.tab === tab.id ? 'page' : undefined}
              onclick={(e) => {
                e.preventDefault();
                go(tab.id);
              }}
            >
              <Icon name={tab.icon} scale={2} />
              <span class="tab-label">{tab.label}</span>
              <kbd class="cap key" aria-hidden="true">{i + 1}</kbd>
            </a>
          </li>
        {/each}
      </ul>
    </nav>

    <main id="main" bind:this={mainEl} tabindex="-1">
      <Notices />
      {#if nav.tab === 'home'}<RegionPanel firstOnly />{/if}
      {#if prefs.value.tutorial === 'pending'}
        <div class="note stack">
          <p>처음 만났어요! 호봉이의 주요 기능을 함께 알아볼까요?</p>
          <div class="btn-row wrap">
            <button type="button" class="btn" onclick={() => (tutorialOpen = true)}>
              첫 사용 안내 시작
            </button>
            <button type="button" class="btn" onclick={() => prefs.set({ tutorial: 'skipped' })}>
              나중에 보기
            </button>
          </div>
        </div>
      {/if}
      {#if nav.tab === 'home'}
        <Home />
      {:else if nav.tab === 'leave'}
        <Leave />
      {:else if nav.tab === 'badges'}
        <Badges />
      {:else if nav.tab === 'card'}
        <CardMaker />
      {:else if nav.tab === 'world'}
        {@render worldWindow(view.baseLook, worldArrival, true, () => go('home'))}
      {:else}
        <Settings />
      {/if}
      <footer class="foot cap muted">
        <p>
          {footerTarget(
            view.careerRules.track.target ?? view.rules.target.label,
            view.showIdentityHome ? trackNameOf(view.careerRules) : view.careerRules.track.label,
          )} 기준 · 규정 확인일 {formatKorean(view.rules.meta.verifiedAt, false)} · 공식 인사·급여 시스템의
          기록이 기준이며 이 화면은 참고용이에요.
        </p>
      </footer>
    </main>
  </div>

  <Toasts />
  {#if tutorialOpen}
    <TutorialDialog onclose={() => (tutorialOpen = false)} />
  {/if}
  {#if app.celebration}
    <Celebration event={app.celebration} />
  {:else if app.welcomeBack}
    <WelcomeBack info={app.welcomeBack} />
  {/if}
{/if}
{#if worldLaunch.request}
  {@const request = worldLaunch.request}
  {@render worldWindow(request.look, request.arrival, false, () => worldLaunch.close())}
{/if}
{#if contactOpen}
  <DeveloperContact
    onclose={async () => {
      contactOpen = false;
      await tick();
      const trigger = contactTrigger?.isConnected
        ? contactTrigger
        : document.getElementById('developer-contact');
      if (!document.documentElement.hasAttribute('data-modal')) {
        trigger?.focus({ preventScroll: true });
      }
    }}
  />
{/if}

<style>
  .contact-launch {
    min-width: 44px;
    min-height: 44px;
  }
  :global(:root[data-modal]) .contact-launch {
    pointer-events: none;
  }
  @media (max-width: 719px) {
    .contact-launch {
      padding-inline: 6px;
    }
    .contact-prefix {
      display: none;
    }
  }
  .boot {
    min-height: 100vh;
  }
  .skip {
    position: fixed;
    left: 9px;
    top: -80px;
    z-index: 200;
  }
  .skip:focus {
    top: calc(9px + var(--safe-t));
  }
  .shell {
    min-height: 100vh;
    min-height: 100dvh;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto 1fr;
    grid-template-areas:
      'top'
      'main';
  }
  /* 막 깨어났을 때: 머리띠와 탭이 먼저 서서히 나타나고 홈의 창들이 차례로 뒤따른다(Home.svelte) */
  @keyframes shell-in {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }
  .shell.entering .top,
  .shell.entering .tabs {
    animation: shell-in 0.2s ease-out both;
  }
  .top {
    grid-area: top;
    position: sticky;
    top: 0;
    z-index: 20;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 9px;
    padding: calc(6px + var(--safe-t)) calc(12px + var(--safe-r)) 6px calc(12px + var(--safe-l));
    background: var(--title-bg);
    color: var(--title-ink);
    box-shadow: 0 var(--u) 0 0 var(--line);
  }
  .top-end {
    display: flex;
    align-items: center;
    gap: 6px;
    flex: none;
  }
  /* 소리 단추: 남색 머리줄 위의 글자 색. 눌린 모습(aria-pressed)은 내려앉지 않고 글자·아이콘으로만 알린다 */
  .sound {
    color: var(--title-ink);
    min-width: 44px;
  }
  .sound[aria-pressed='true'] {
    transform: none;
  }
  .sound-label {
    font-family: var(--font-cap);
    font-size: 12px;
    line-height: 18px;
  }
  @media (max-width: 479px) {
    .sound-label {
      display: none;
    }
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 9px;
    min-width: 0;
  }
  .names {
    gap: 0;
  }
  .names h1 {
    font-weight: 400;
    line-height: 21px;
  }
  .sub {
    opacity: 0.85;
    line-height: 15px;
  }
  main {
    grid-area: main;
    min-width: 0;
    width: 100%;
    max-width: 1320px;
    margin: 0 auto;
    padding: 12px calc(9px + var(--safe-r)) calc(var(--tabbar-h) + var(--safe-b) + 24px)
      calc(9px + var(--safe-l));
    outline: none;
  }
  .foot {
    margin: 18px 6px 0;
    text-align: center;
  }

  /* 하단 탭(모바일) */
  .tabs {
    position: fixed;
    z-index: 30;
    left: 0;
    right: 0;
    bottom: 0;
    padding: 0 var(--safe-r) var(--safe-b) var(--safe-l);
    background: var(--panel);
    box-shadow: 0 calc(var(--u) * -1) 0 0 var(--line);
  }
  .tabs ul {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }
  .tab {
    position: relative;
    display: grid;
    justify-items: center;
    align-content: center;
    gap: 0;
    height: var(--tabbar-h);
    color: var(--ink-2);
    text-decoration: none;
    touch-action: manipulation;
    user-select: none;
    -webkit-user-select: none;
  }
  .tab-label {
    font-family: var(--font-cap);
    font-size: 12px;
    line-height: 18px;
  }
  .tab[href='#world'] .tab-label {
    font-size: 11px;
    white-space: nowrap;
  }
  .tab[aria-current='page'] {
    color: var(--ink);
    background: var(--panel-2);
    box-shadow: inset 0 var(--u) 0 0 var(--accent);
  }
  .tab:active {
    background: var(--panel-2);
  }
  .tab:focus-visible {
    outline-offset: -6px;
  }
  .key {
    display: none;
  }
  :global(:root[data-typing]) .tabs {
    display: none;
  }

  /*
   * 높이가 낮은 화면(가로로 든 휴대폰, 확대 200% 의 640×360 등, #45): 머리띠를 붙이지 않고(본문과 함께 올라간다)
   * 아래 탭은 아이콘과 이름을 한 줄에 놓아 낮춘다. 둘이 화면의 1/3 을 차지하지 않게
   */
  @media (max-height: 480px) {
    .top {
      position: static;
    }
    .tab {
      grid-auto-flow: column;
      gap: 6px;
    }
  }

  /* 옆 레일(태블릿·데스크톱) */
  @media (min-width: 720px) {
    .shell {
      --rail: 84px;
      grid-template-columns: var(--rail) minmax(0, 1fr);
      grid-template-areas:
        'tabs top'
        'tabs main';
    }
    :global(:root) {
      --rail-w: 84px;
    }
    .tabs {
      grid-area: tabs;
      position: sticky;
      top: 0;
      bottom: auto;
      align-self: start;
      height: 100vh;
      height: 100dvh;
      padding: calc(9px + var(--safe-t)) 0 9px var(--safe-l);
      box-shadow: var(--u) 0 0 0 var(--line);
      overflow-y: auto;
    }
    :global(:root[data-typing]) .tabs {
      display: block;
    }
    .tabs ul {
      grid-template-columns: 1fr;
      gap: 3px;
    }
    .tab {
      height: 72px;
    }
    .tab[aria-current='page'] {
      box-shadow: inset var(--u) 0 0 0 var(--accent);
    }
    main {
      padding: 18px calc(18px + var(--safe-r)) 30px 18px;
    }
  }
  @media (min-width: 1100px) {
    .shell {
      --rail: 168px;
    }
    :global(:root) {
      --rail-w: 168px;
    }
    .tab {
      grid-template-columns: auto 1fr auto;
      justify-items: start;
      align-items: center;
      gap: 9px;
      height: 54px;
      padding: 0 12px;
    }
    .tab-label {
      font-family: var(--font-body);
      font-size: 15px;
      line-height: 24px;
    }
    .key {
      display: block;
      padding: 0 6px;
      box-shadow: 0 0 0 var(--u) var(--ink-2);
      opacity: 0.7;
    }
  }
  @media print {
    main {
      padding: 0;
    }
  }
</style>
