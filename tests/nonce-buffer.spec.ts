import { expect, test } from "@playwright/test";
import report from "../public/nonce-buffer.json";

test("synthetic durable-nonce buffer report has verified round trips", async ({
  request,
}) => {
  expect(await (await request.get("/nonce-buffer.json")).json()).toEqual(
    report,
  );
  expect(report.documentation).toMatch(/^https:\/\//);
  expect(report.shapes).toHaveLength(3);
  for (const row of report.shapes) {
    expect(row.signaturesVerified).toBe(true);
    expect(row.roundTripBytes).toBe(row.wireBytes);
    expect(row.wireBytes).toBe(row.messageBytes + row.signerSlots);
  }
  expect(report.shapes[1]!.advanceFirst).toBe(true);
  expect(report.shapes[1]!.nonceWritable).toBe(true);
  expect(report.shapes[2]!.signerSlots).toBeGreaterThan(
    report.shapes[1]!.signerSlots,
  );
});
