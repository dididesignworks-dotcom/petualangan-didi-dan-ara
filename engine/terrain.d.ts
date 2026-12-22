/** `rows` berisi '.' lantai, ':' medan sulit, '%' semak lebat, 'o' benda rendah, '#' dinding, '~' air; `walls` berisi sekat tipis "v{x},{y}" atau "h{x},{y}". */
export function terrainFor(locationId: string): { rows: string[]; walls: Set<string> };
