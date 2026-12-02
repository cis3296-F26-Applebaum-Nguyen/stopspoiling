/**
 * Popup. Shell only for now: shows the name and confirms the extension loaded.
 * Settings, schedule status and pause controls come in later PRs.
 */
export default function App() {
  const { version } = browser.runtime.getManifest();

  return (
    <main className="popup">
      <header>
        <h1>StopSpoiling</h1>
        <p className="sites">Blocks NBA scores on ESPN</p>
      </header>

      <p className="status" role="status">
        <span aria-hidden="true">✓</span> Extension loaded (v{version})
      </p>
    </main>
  );
}
