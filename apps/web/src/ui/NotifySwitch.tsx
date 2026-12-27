import { useState } from 'react';
import { useApp } from '../lib/app';
import { askPermission, notifyMode } from '../lib/notify';
export function NotifySwitch() {
  const { settings, set, place } = useApp();
  const [err, setErr] = useState('');
  const mode = notifyMode();
  if (mode === 'none') return null;
  const flip = async (on: boolean) => {
    setErr(''); if (!on) return set({ notify: false });
    if (await askPermission().catch(() => false)) set({ notify: true });
    else setErr('Notifications are blocked. Allow them for iHANDA in your phone’s settings, then try again.');
  };
  return <><label className="sw"><span><b>Notify me about PAGASA alerts</b><small>Flood advisories, heavy rainfall warnings and cyclone bulletins</small><small>{mode === 'background' ? `For ${place.name}. Checks about every hour, even when closed` : `For ${place.name}, only while iHANDA is open`}</small></span><input type="checkbox" role="switch" checked={settings.notify} onChange={(e) => void flip(e.target.checked)} /></label>{err && <p className="badtext" role="alert">{err}</p>}</>;
}
