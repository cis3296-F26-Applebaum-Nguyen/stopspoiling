import { updateBoard } from '@/lib/extension-storage';
import {
  ensureRefreshAlarm,
  isRefreshMessage,
  REFRESH_ALARM,
  refreshSchedule,
} from '@/lib/schedule-refresh';

/**
 * Background service worker (MV3). Chrome can stop it at any time, so it
 * must not keep state in variables: everything lives in chrome.storage.
 *
 * #27: downloads schedule.json on install, on browser start, every three
 * hours (alarm), and when the popup's Refresh button asks.
 */
export default defineBackground(() => {
  // Listeners are registered synchronously so Chrome can wake the worker for them.
  browser.runtime.onInstalled.addListener(() => {
    void ensureRefreshAlarm();
    void refreshSchedule();
  });

  browser.runtime.onStartup.addListener(() => {
    void ensureRefreshAlarm();
    void refreshSchedule();
  });

  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === REFRESH_ALARM) void refreshSchedule();
  });

  browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === 'stopspoiling:board') {
      void updateBoard('espn', message.change).then(() => sendResponse(true), () => sendResponse(false));
      return true;
    }
    if (!isRefreshMessage(message)) return undefined;
    void refreshSchedule().then(sendResponse);
    return true; // answer asynchronously
  });

  // The alarm survives worker restarts, but re-check in case it was cleared (REQ-3.2).
  void ensureRefreshAlarm();
});
