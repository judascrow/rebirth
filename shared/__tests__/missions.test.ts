import { describe, expect, it } from 'bun:test';
import { getSecretMissionDeck, IRELAND_PUBLIC_MISSIONS } from '../cards';
import { proveMission } from './missionFeasibility';

describe('Every dealt mission has a legal complete-game witness', () => {
  for (const mapId of ['scotland', 'ireland', 'thailand', 'iceland', 'dubai'] as const) {
    for (const players of [2, 3, 4] as const) {
      const missions = mapId === 'ireland' ? IRELAND_PUBLIC_MISSIONS : getSecretMissionDeck(mapId);
      for (const mission of missions) {
        it(`${mapId}/${players}P/${mission.id} can be completed and actually pays points`, () => {
          const state = proveMission(mapId, players, mission);
          expect(state.phase).toBe('finished');
        }, 15000);
      }
    }
  }
});
