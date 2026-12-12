import { describe, expect, test } from "vitest";
import {
  assertSafeExternalUrl,
  isPrivateOrReservedIp,
} from "../../../backend/src/routes/automation-runner.js";

describe("SSRF private/reserved IP and URL validation", () => {
  test("identifies loopback, RFC1918, cloud metadata, and IPv6 private addresses", () => {
    expect(isPrivateOrReservedIp("127.0.0.1")).toBe(true);
    expect(isPrivateOrReservedIp("10.0.0.8")).toBe(true);
    expect(isPrivateOrReservedIp("172.16.5.4")).toBe(true);
    expect(isPrivateOrReservedIp("192.168.1.20")).toBe(true);
    expect(isPrivateOrReservedIp("169.254.169.254")).toBe(true);
    expect(isPrivateOrReservedIp("100.64.0.1")).toBe(true);
    expect(isPrivateOrReservedIp("::1")).toBe(true);
    expect(isPrivateOrReservedIp("fe80::1")).toBe(true);
    expect(isPrivateOrReservedIp("fd00::1234")).toBe(true);
    expect(isPrivateOrReservedIp("::ffff:169.254.169.254")).toBe(true);

    expect(isPrivateOrReservedIp("93.184.216.34")).toBe(false);
    expect(isPrivateOrReservedIp("2606:2800:220:1:248:1893:25c8:1946")).toBe(false);
  });

  test("blocks non-HTTPS, credentials, localhost, metadata IPs, and DNS rebinding to private IPs", async () => {
    await expect(
      assertSafeExternalUrl("http://hooks.example.com/webhook"),
    ).rejects.toThrow(/HTTPS/);

    await expect(
      assertSafeExternalUrl("https://user:pass@hooks.example.com/webhook"),
    ).rejects.toThrow(/credentials/);

    await expect(
      assertSafeExternalUrl("https://localhost/webhook"),
    ).rejects.toThrow(/restricted/);

    await expect(
      assertSafeExternalUrl("https://metadata.google.internal/computeMetadata/v1/"),
    ).rejects.toThrow(/restricted/);

    await expect(
      assertSafeExternalUrl("https://169.254.169.254/latest/meta-data/"),
    ).rejects.toThrow(/restricted/);

    await expect(
      assertSafeExternalUrl("https://[::1]/admin"),
    ).rejects.toThrow(/restricted/);

    const privateDns = async () => [{ address: "10.24.0.5", family: 4 }];
    await expect(
      assertSafeExternalUrl("https://rebind.example.test/hook", privateDns),
    ).rejects.toThrow(/restricted network address/);

    const publicDns = async () => [{ address: "93.184.216.34", family: 4 }];
    const ok = await assertSafeExternalUrl(
      "https://hooks.example.test/deliver",
      publicDns,
    );
    expect(ok.hostname).toBe("hooks.example.test");
  });
});
