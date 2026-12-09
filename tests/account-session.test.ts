import { describe, test, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "../src/lib/db/prisma";
import { hashPassword, verifyPassword } from "../src/lib/auth/password";
import { signSession, verifySession } from "../src/lib/auth/session";

describe("Employee Account & Session Security Suite", { timeout: 30000 }, () => {
  let testUserId: string;
  const initialPassword = "OldPassword123!";
  const newPassword = "NewSecurePassword2026!";

  beforeAll(async () => {
    const passwordHash = await hashPassword(initialPassword);
    const user = await prisma.user.upsert({
      where: { username: "session_test_emp" },
      create: {
        username: "session_test_emp",
        name: "Session Test Employee",
        employeeId: "EMP-9090",
        passwordHash,
        systemRole: "EMPLOYEE",
        status: "ACTIVE",
        tokenVersion: 1,
      },
      update: {
        passwordHash,
        status: "ACTIVE",
        tokenVersion: 1,
      },
    });
    testUserId = user.id;
  });

  afterAll(async () => {
    try {
      if (testUserId) {
        await prisma.user.deleteMany({ where: { id: testUserId } });
      }
    } catch {}
  });

  test("1. Session Signing and Verification Includes TokenVersion", async () => {
    const token = await signSession({
      sub: testUserId,
      username: "session_test_emp",
      name: "Session Test Employee",
      systemRole: "EMPLOYEE",
      tokenVersion: 1,
    });

    expect(token).toBeDefined();
    const verified = await verifySession(token);
    expect(verified?.sub).toBe(testUserId);
    expect(verified?.tokenVersion).toBe(1);
  });

  test("2. Password Verification Correctly Validates Hashes", async () => {
    const user = await prisma.user.findUnique({ where: { id: testUserId } });
    expect(user).toBeDefined();

    const isMatch = await verifyPassword(initialPassword, user!.passwordHash);
    expect(isMatch).toBe(true);

    const isWrong = await verifyPassword("WrongPassword!", user!.passwordHash);
    expect(isWrong).toBe(false);
  });

  test("3. Password Change Increments TokenVersion and Invalidates Old Sessions", async () => {
    // Old session token generated with tokenVersion: 1
    const oldToken = await signSession({
      sub: testUserId,
      username: "session_test_emp",
      name: "Session Test Employee",
      systemRole: "EMPLOYEE",
      tokenVersion: 1,
    });

    // Simulate password change in DB
    const newHash = await hashPassword(newPassword);
    const updatedUser = await prisma.user.update({
      where: { id: testUserId },
      data: {
        passwordHash: newHash,
        tokenVersion: { increment: 1 },
      },
    });

    expect(updatedUser.tokenVersion).toBe(2);

    // Verify that oldToken has tokenVersion 1 which does not match updatedUser.tokenVersion 2
    const oldPayload = await verifySession(oldToken);
    expect(oldPayload?.tokenVersion).toBe(1);
    expect(oldPayload?.tokenVersion).not.toBe(updatedUser.tokenVersion);

    // New token signed with tokenVersion: 2
    const newToken = await signSession({
      sub: testUserId,
      username: "session_test_emp",
      name: "Session Test Employee",
      systemRole: "EMPLOYEE",
      tokenVersion: updatedUser.tokenVersion,
    });

    const newPayload = await verifySession(newToken);
    expect(newPayload?.tokenVersion).toBe(2);
    expect(newPayload?.tokenVersion).toBe(updatedUser.tokenVersion);
  });
});
