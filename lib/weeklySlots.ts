const header =
  "slot,unix_time,non_votes,unencodable,measured,over8192,over12288,execution_cu";
export function slots(csv: string) {
  const [first, ...rows] = csv.trim().split(/\r?\n/);
  if (first !== header || !rows.length)
    throw Error("Use the weekly CSV header and at least one slot.");
  const data = new Map<number, string>();
  for (const [index, line] of rows.entries()) {
    const values = line.split(",").map(Number);
    const [slot, time, total, excluded, count, eight, twelve] = values;
    if (
      !/^\d+(,\d+){7}$/.test(line) ||
      !values.every(Number.isSafeInteger) ||
      !slot ||
      !time ||
      total !== excluded + count ||
      count < eight ||
      eight < twelve ||
      data.has(slot)
    )
      throw Error("Invalid or duplicate slot on line " + (index + 2) + ".");
    data.set(slot, values.join(","));
  }
  return data;
}
