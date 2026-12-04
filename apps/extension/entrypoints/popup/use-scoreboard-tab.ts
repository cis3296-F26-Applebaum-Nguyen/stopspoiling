import { useEffect, useRef, useState } from 'react';
import { READ_SCOREBOARD, type ScoreboardSnapshot } from '@/lib/saved-games';

type TabState = ScoreboardSnapshot | { status: 'checking' | 'disconnected' | 'demo'; games: [] };

export function useScoreboardTab() {
  const [scoreboard, setScoreboard] = useState<TabState>({ status: 'checking', games: [] });
  const [canReload, setCanReload] = useState(false);
  const tabId = useRef<number | undefined>(undefined);

  useEffect(() => {
    let active = true;
    let revision = 0;

    async function check() {
      const current = ++revision;
      let unavailable: TabState['status'] = 'disconnected';
      try {
        const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
        if (!active || current !== revision) return;
        tabId.current = tab?.id;
        setCanReload(tab?.id !== undefined);
        if (tab?.id === undefined) {
          setScoreboard({ status: 'disconnected', games: [] });
          return;
        }
        if (tab.url?.split('#', 1)[0] === browser.runtime.getURL('/demo.html')) {
          setScoreboard({ status: 'demo', games: [] });
          return;
        }
        if (tab.status === 'loading') unavailable = 'checking';
        const response: ScoreboardSnapshot | undefined = await browser.tabs.sendMessage(tab.id, READ_SCOREBOARD);
        if (!active || current !== revision) return;
        setScoreboard(response ?? { status: unavailable, games: [] });
      } catch {
        if (active && current === revision) setScoreboard({ status: unavailable, games: [] });
      }
    }

    void check();
    const interval = setInterval(() => void check(), 900);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  async function reloadTab() {
    if (tabId.current === undefined) return;
    const id = tabId.current;
    setScoreboard({ status: 'checking', games: [] });
    await browser.tabs.reload(id);
  }

  return { scoreboard, canReload, reloadTab };
}
