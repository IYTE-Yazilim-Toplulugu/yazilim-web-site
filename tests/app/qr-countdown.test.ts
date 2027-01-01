import { describe, expect, it } from "vitest";
import { formatSeconds, remainingSeconds } from "@/utils/qr_countdown_util";

const EXPIRES_AT = "2026-12-20T12:01:00Z";
const at = (iso: string) => new Date(iso).getTime();

describe("remainingSeconds", () => {
  it.each([
    ["2026-12-20T12:00:00.000Z", 60],
    ["2026-12-20T12:00:00.400Z", 60], // yukari yuvarlanir
    ["2026-12-20T12:00:59.900Z", 1], // son saniye bitmeden 0 olmaz
    ["2026-12-20T12:01:00.000Z", 0],
    ["2026-12-20T12:30:00.000Z", 0], // sekme uzun sure arkada kaldiysa eksiye dusmez
  ])("%s aninda %i saniye kalir", (now, expected) => {
    expect(remainingSeconds(EXPIRES_AT, at(now))).toBe(expected);
  });
});

describe("formatSeconds", () => {
  it.each([[0, "0:00"], [7, "0:07"], [42, "0:42"], [60, "1:00"], [120, "2:00"]])(
    "%i -> %s",
    (seconds, expected) => {
      expect(formatSeconds(seconds)).toBe(expected);
    }
  );
});
