/** 생활 기록은 기존 임용정보 패키지와 별도 저장. 구버전 앱도 이 키를 건드리지 않는다. */
import { emptyLife, readLife, type LifeData } from '../character/life.ts';

export const LIFE_KEY = 'hobong.life.v1';

class LifeStore {
  value = $state<LifeData>(emptyLife());
  status = $state<'saved' | 'unsaved' | 'conflict' | 'blocked'>('saved');
  #base: string | null = null;
  #pending = false;

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', (event) => {
        if (event.key === LIFE_KEY || event.key === null) this.load();
      });
    }
  }

  load(): void {
    if (this.#pending) return;
    try {
      const raw = localStorage.getItem(LIFE_KEY);
      const data = raw === null ? emptyLife() : readLife(raw);
      if (!data) {
        this.status = 'blocked';
        return;
      }
      this.#base = raw;
      this.value = data;
      this.status = 'saved';
    } catch {
      this.status = 'unsaved';
    }
  }

  set(next: LifeData): boolean {
    if (this.status === 'blocked') return false;
    const valid = readLife(JSON.stringify(next));
    if (!valid) return false;
    this.value = valid;
    this.#pending = true;
    this.retry();
    return true;
  }

  retry(): void {
    if (!this.#pending) return;
    try {
      const raw = localStorage.getItem(LIFE_KEY);
      const next = JSON.stringify(this.value);
      if (raw !== this.#base && raw !== next) {
        this.status = 'conflict';
        return;
      }
      localStorage.setItem(LIFE_KEY, next);
      if (localStorage.getItem(LIFE_KEY) !== next) {
        this.status = 'conflict';
        return;
      }
      this.#base = next;
      this.#pending = false;
      this.status = 'saved';
    } catch {
      this.status = 'unsaved';
    }
  }
}

export const life = new LifeStore();
