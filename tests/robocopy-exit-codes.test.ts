import { describe, expect, it } from "vitest";
import { isRobocopySuccess } from "../src/robocopy/robocopy-exit-codes";

describe("robocopy exit codes", () => {
  it("treats 0-7 as success", () => {
    for (let code = 0; code < 8; code += 1) expect(isRobocopySuccess(code)).toBe(true);
  });

  it("treats null and >=8 as errors", () => {
    expect(isRobocopySuccess(null)).toBe(false);
    expect(isRobocopySuccess(8)).toBe(false);
    expect(isRobocopySuccess(16)).toBe(false);
  });
});
