import { DEMO_GAMES, DEMO_PROFILE, DEMO_ACHIEVEMENTS } from '../data/demoData.js';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const clone = (value) => structuredClone(value);

export function createDemoApi() {
  return {
    mode: 'demo',
    async getProfile() {
      await wait(180);
      return clone(DEMO_PROFILE);
    },
    async getOwnedGames() {
      await wait(320);
      return { games: clone(DEMO_GAMES), fetchedAt: Date.now() };
    },
    async getGameAchievements(_steamid, appid) {
      await wait(260);
      const data = DEMO_ACHIEVEMENTS[Number(appid)];
      if (!data) {
        return { achievements: [], gameName: '', percentsAvailable: false, fetchedAt: Date.now() };
      }
      return clone(data);
    },
    async getFreshPlayerProgress(_steamid, appid) {
      await wait(220);
      const data = DEMO_ACHIEVEMENTS[Number(appid)];
      const progress = {};
      for (const item of data?.achievements || []) progress[item.apiName] = item.unlocked;
      return { progress, gameName: data?.gameName || '' };
    },
  };
}
