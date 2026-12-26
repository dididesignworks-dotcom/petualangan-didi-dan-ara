type Place = { id: string; name: string; spots?: { name: string }[] };
export function findPlace(locName: string, spotName: string, locations: Place[]): { locationId: string; spotName: string } | null;
export function findTravel(text: string, locations: Place[], current?: { locationId?: string; spotName?: string }): { locationId: string; spotName: string } | null;
