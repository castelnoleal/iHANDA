import { useEffect } from 'react';
import { heavyRainNotice } from '@wx/core';
import { loadLocal, saveLocal } from './store';
import { useApp } from './app';
import { useAlerts, useBulletins } from './ph';

/** Bridge that instApped adds to its Android apps. `setFeedQuery` exists only in versions with place-based background checks. */
interface Bridge { notify?(t: string, b: string, tag: string): void; notificationPermission?(): string; setFeedQuery?(q: string): void; feedChecksEnabled?(): boolean }
const bridge = () => (window as unknown as { CastelApp?: Bridge }).CastelApp;
export type NotifyMode = 'background' | 'open' | 'none';
/** What this device can really do, so the switch never promises more. */
export function notifyMode(): NotifyMode {
  if (bridge()?.setFeedQuery && bridge()?.feedChecksEnabled?.()) return 'background';
  return bridge()?.notify || ('Notification' in window && 'serviceWorker' in navigator) ? 'open' : 'none';
}
export async function askPermission(): Promise<boolean> {
  if (!('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  return (await Notification.requestPermission()) === 'granted';
}
async function show(title: string, body: string, tag: string) {
  const b = bridge();
  if (b?.notify) { b.notify(title, body, tag); return; }
  if (!('Notification' in window) || Notification.permission !== 'granted') throw new Error('not allowed');
  const reg = await navigator.serviceWorker.ready;
  await reg.showNotification(title, { body, tag, icon: './icon-192.png', badge: './icon-192.png' });
}
/** Runs while the app is open. Each alert is announced once. */
export function useNotifier() {
  const { settings, place, now } = useApp();
  const a = useAlerts(), b = useBulletins();
  const tc = b.data?.items.find((x) => x.id === 'cyclone' && x.state === 'issued');
  const list: (readonly [string, string, string])[] = [...a.here.map((x) => [`pagasa-${x.id}`, `PAGASA: ${x.event || 'Alert'}`, `${place.name}. ${x.headline || x.title}`] as const),
    ...(tc?.issued && now - b.data!.fetchedAt < 6 * 3_600_000 ? [[`tc-${tc.issued}`, 'PAGASA: Tropical cyclone bulletin', `Issued ${tc.issued}`] as const] : [])];
  const rain = b.data && now - b.data.fetchedAt < 3 * 3_600_000 ? heavyRainNotice(b.data.items.find((x) => x.id === 'rainfall'), place, now) : null;
  if (rain) list.push([rain.id, rain.title, rain.body] as const);
  const key = list.map((x) => x[0]).join();
  useEffect(() => {
    // In background mode instApped announces alerts itself, also on opening. Doing it here too would repeat them.
    if (!settings.notify || notifyMode() === 'background') return;
    const seen = new Set(loadLocal<string[]>('wx.notified', []));
    for (const [id, t, body] of list) if (!seen.has(id)) { seen.add(id); show(t, body, id).then(() => saveLocal('wx.notified', [...seen].slice(-80)), () => {}); }
  }, [settings.notify, key]);
  useEffect(() => { bridge()?.setFeedQuery?.(settings.notify ? `lat=${place.lat.toFixed(2)}&lon=${place.lon.toFixed(2)}` : ''); }, [settings.notify, place.lat, place.lon]);
}
