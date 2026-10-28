import type { EncounterEntry, EncounterTable } from '$lib/types';

const entry = (
	id: string,
	min: number,
	max: number,
	text: string,
	count: string,
	oneShot = false
): EncounterEntry => ({
	id: `default-${id}`,
	min,
	max,
	text,
	count,
	oneShot,
	used: false,
	timesConfirmed: 0
});

// Creatures that fit any environment, from the Shadowdark core bestiary.
export const DEFAULT_TABLES: EncounterTable[] = [
	{
		id: 'default',
		name: 'Default table',
		dice: '2d6',
		entries: [
			entry('dragon', 2, 2, 'Dragon (SD 210)', '1', true),
			entry('troll', 3, 3, 'Troll (SD 259)', '1'),
			entry('ogre', 4, 4, 'Ogres (SD 239)', '1d2'),
			entry('gnolls', 5, 5, 'Gnolls (SD 220)', '1d6'),
			entry('rats', 6, 6, 'Giant rats (SD 245)', '2d6'),
			entry('goblins', 7, 7, 'Goblins (SD 221)', '2d6'),
			entry('bandits', 8, 8, 'Bandits (SD 197)', '2d4'),
			entry('orcs', 9, 9, 'Orcs (SD 240)', '2d4'),
			entry('skeletons', 10, 10, 'Skeletons (SD 251)', '2d4'),
			entry('ghouls', 11, 11, 'Ghouls (SD 217)', '1d4'),
			entry(
				'wizard',
				12,
				12,
				'Wizard (SD 230 - Lich, use without undead traits and phylactery)',
				'1',
				true
			)
		]
	}
];
