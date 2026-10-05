import type { Activity, Attitude, Distance } from './types';

// Display text shared by modules and components, so it has one source. Labels
// only: no rules belong here.

export const DISTANCE_LABELS: Record<Distance, string> = {
	close: 'close',
	near: 'near',
	far: 'far'
};

export const ATTITUDE_LABELS: Record<Attitude, string> = {
	hostile: 'hostile',
	suspicious: 'suspicious',
	neutral: 'neutral',
	curious: 'curious',
	friendly: 'friendly'
};

export const ACTIVITY_LABELS: Record<Activity, string> = {
	hunting: 'hunting',
	eating: 'eating',
	nesting: 'building/nesting',
	socializing: 'socializing/playing',
	guarding: 'guarding',
	sleeping: 'sleeping'
};
