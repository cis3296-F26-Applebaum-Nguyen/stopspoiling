import { startScoreboard } from '@/lib/scoreboard';
import { startReplay } from './replay';
import '@/entrypoints/espn.content/scoreboard.css';
import './style.css';

startScoreboard(document, 'demo');
startReplay();
