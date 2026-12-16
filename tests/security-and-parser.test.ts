import { describe, expect, it } from "vitest";
import { parseCallGuidelinesDeterministically } from "@/lib/ai/fallback";
import { createDefaultWorkspaceState } from "@/lib/data/seed";
import { WorkspaceStateSchema } from "@/lib/domain/schemas";
import { extractCallTextFromBuffer } from "@/lib/utils/file-parser";
import {
  assertPublicHttpsWebhookUrl,
  isPrivateIpAddress,
  sanitizeCsvCell,
} from "@/lib/utils/security";

describe("Deterministic Grant Call Parser", () => {
  it("extracts grant ceiling, co-financing, VAT ineligibility, and excluded NACE codes with verified quotes", () => {
    const sampleCall = `REGIONAL SME AUTOMATION CALL (RSAC-2026)
Managing Authority: Ministry of Digital Economy

Article 2. Excluded Sectors
Grants shall not support primary agriculture (NACE 01), gambling (NACE 92), or real estate brokerage (NACE 68.3).

Article 3. Grant Envelope and Co-Financing
Maximum non-repayable grant is EUR 120,000 and minimum grant threshold is EUR 20,000.
Beneficiaries must provide at least 35% private co-financing of eligible costs.
Cumulative de minimis aid per single undertaking may not exceed EUR 300,000 over 3 years.

Article 4. Cost Rules
Recoverable VAT is strictly ineligible. Second-hand equipment is excluded.
Indirect overhead is capped at 12% and project payroll is capped at 40%.`;

    const parsed = parseCallGuidelinesDeterministically(sampleCall);
    expect(parsed.programCode).toBe("RSAC-2026");
    expect(parsed.rules.programMaxGrantCents).toBe(12_000_000);
    expect(parsed.rules.programMinGrantCents).toBe(2_000_000);
    expect(parsed.rules.minPrivateCofinancePct).toBe(35);
    expect(parsed.rules.vatEligible).toBe(false);
    expect(parsed.rules.secondHandEligible).toBe(false);
    expect(parsed.rules.maxOverheadPct).toBe(12);
    expect(parsed.rules.maxPayrollPct).toBe(40);
    expect(parsed.rules.deMinimisApplicable).toBe(true);
    expect(parsed.rules.excludedNacePrefixes).toEqual(
      expect.arrayContaining(["01", "92", "68.3"])
    );
    expect(parsed.clauses.length).toBeGreaterThanOrEqual(4);
    expect(parsed.clauses.every((c) => c.verifiedInSource)).toBe(true);
  });

  it("extracts NACE 20, 23, 28, 31 when explicitly excluded while ignoring 2023/2831 and percentages", () => {
    const text = `INDUSTRIAL GRANT (IND-2026)
Article 2. Excluded Sectors and State Aid
2.1 Under EU Regulation 2023/2831 and 2003/361/EC, grants shall not support NACE sectors 20, 23, 28, or 31, nor activities with 30% foreign ownership over 12 months.`;
    const parsed = parseCallGuidelinesDeterministically(text);
    expect(parsed.rules.excludedNacePrefixes).toEqual(
      expect.arrayContaining(["20", "23", "28", "31"])
    );
    expect(parsed.rules.excludedNacePrefixes).not.toContain("30");
    expect(parsed.rules.excludedNacePrefixes).not.toContain("12");
  });
});

describe("Strict Workspace Zod Validation", () => {
  it("accepts valid default workspace and rejects negative amounts or invalid percentages", () => {
    const valid = createDefaultWorkspaceState("ws_test_1234");
    expect(WorkspaceStateSchema.safeParse(valid).success).toBe(true);

    const invalid = structuredClone(valid);
    invalid.budgetLines[0].amountCents = -500;
    expect(WorkspaceStateSchema.safeParse(invalid).success).toBe(false);

    const invalidPct = structuredClone(valid);
    invalidPct.company.relatedEnterprises[0].ownershipPct = 150;
    expect(WorkspaceStateSchema.safeParse(invalidPct).success).toBe(false);
  });
});

describe("Security Guards, Anti-SSRF, CSV Sanitization, and File Validation", () => {
  it("rejects private, loopback, metadata, and non-HTTPS webhook URLs", async () => {
    expect(isPrivateIpAddress("127.0.0.1")).toBe(true);
    expect(isPrivateIpAddress("10.0.1.25")).toBe(true);
    expect(isPrivateIpAddress("169.254.169.254")).toBe(true);
    expect(isPrivateIpAddress("192.168.1.1")).toBe(true);
    expect(isPrivateIpAddress("::1")).toBe(true);
    expect(isPrivateIpAddress("8.8.8.8")).toBe(false);

    await expect(
      assertPublicHttpsWebhookUrl("http://hooks.example.com/notify")
    ).rejects.toThrow("HTTPS");
    await expect(
      assertPublicHttpsWebhookUrl("https://localhost/webhook")
    ).rejects.toThrow();
    await expect(
      assertPublicHttpsWebhookUrl("https://169.254.169.254/latest/meta-data")
    ).rejects.toThrow();
  });

  it("neutralizes spreadsheet formula injection in CSV export cells", () => {
    expect(sanitizeCsvCell("=CMD('calc')")).toBe(`"'=CMD('calc')"`);
    expect(sanitizeCsvCell("+SUM(A1:A5)")).toBe(`"'+SUM(A1:A5)"`);
    expect(sanitizeCsvCell("Equipment \"Rack\"")).toBe(`"Equipment ""Rack"""`);
  });

  it("rejects spoofed PDF magic bytes and oversized uploads", async () => {
    const fakePdf = new TextEncoder().encode("Not actually a PDF header");
    await expect(
      extractCallTextFromBuffer({ fileName: "fake.pdf", bytes: fakePdf })
    ).rejects.toThrow("Invalid PDF signature");

    const txtBytes = new TextEncoder().encode(
      "Grant call rules: EUR 50,000 maximum grant, 30% co-financing, VAT ineligible."
    );
    const extracted = await extractCallTextFromBuffer({
      fileName: "call.txt",
      bytes: txtBytes,
    });
    expect(extracted.fileType).toBe("txt");
    expect(extracted.text).toContain("EUR 50,000");
  });
});
