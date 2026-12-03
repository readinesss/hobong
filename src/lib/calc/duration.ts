/** 시간 단위 저장값을 정수 분으로 환산해 계산 오차를 방지한다. */
export function minutesOf(hours: number): number {
  return Math.round(hours * 60);
}

export function isMinuteHours(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    Math.abs(value * 60 - minutesOf(value)) < 1e-7
  );
}

export function addHours(a: number, b: number): number {
  return (minutesOf(a) + minutesOf(b)) / 60;
}

export function formatDuration(hours: number, hoursPerDay = 8): string {
  const total = minutesOf(hours);
  const sign = total < 0 ? '-' : '';
  const perDay = minutesOf(hoursPerDay);
  const abs = Math.abs(total);
  const days = Math.floor(abs / perDay);
  const rest = abs % perDay;
  const h = Math.floor(rest / 60);
  const m = rest % 60;
  const parts = [days ? `${days}일` : '', h ? `${h}시간` : '', m ? `${m}분` : ''];
  return sign + (parts.filter(Boolean).join(' ') || '0일');
}

/** 잔여 연가에는 일·시간의 자리를 명시한다. 1시간 미만도 버리지 않는다. */
export function formatDetailedDuration(hours: number, hoursPerDay = 8): string {
  const total = minutesOf(hours);
  const perDay = minutesOf(hoursPerDay);
  const abs = Math.abs(total);
  const days = Math.floor(abs / perDay);
  const rest = abs % perDay;
  const h = Math.floor(rest / 60);
  const m = rest % 60;
  return `${total < 0 ? '-' : ''}${days}일 ${h}시간${m ? ` ${m}분` : ''}`;
}
