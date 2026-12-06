export function parseQatarWaypoints(input) {
  return input.trim().split(/\r?\n/).map((line, index) => {
    const fields = line.split(',');
    const point = fields.map(Number);
    if (fields.length !== 2 || fields.some(field => !field.trim()) || !point.every(Number.isFinite)) {
      throw new Error(`Line ${index + 1}: enter latitude, longitude.`);
    }
    const [lat, lon] = point;
    if (lat < 24.45 || lat > 26.20 || lon < 50.70 || lon > 51.65) {
      throw new Error(`Line ${index + 1}: waypoint is outside the Qatar map bounds.`);
    }
    return point;
  });
}
