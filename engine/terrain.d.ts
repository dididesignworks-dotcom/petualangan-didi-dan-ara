/** `rows` berisi '.' lantai, '#' dinding, '~' air; `walls` berisi sekat tipis "v{x},{y}" atau "h{x},{y}". */
export function terrainFor(locationId: string): { rows: string[]; walls: Set<string> };
