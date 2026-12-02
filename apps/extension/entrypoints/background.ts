/**
 * Background service worker (MV3). Chrome can stop it at any time, so it
 * must not keep state in variables.
 *
 * Shell only for now. #27 adds the schedule download and refresh alarm.
 */
export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(({ reason }) => {
    console.log(`StopSpoiling background worker ready (${reason}).`);
  });
});
