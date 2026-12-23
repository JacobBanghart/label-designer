import { describe, expect, it } from "vite-plus/test";

import { cloudServices, type CloudService } from "./services.ts";
import { readReturn, signInAddress } from "./signIn.ts";

const [drive, dropbox] = cloudServices({ google: "g-id", dropbox: "d-key" }) as [
  CloudService,
  CloudService,
];
const secret = { state: "st", verifier: "v".repeat(43) };
const origin = "https://labels.example";

describe("signInAddress", () => {
  it("asks Dropbox for a code, showing only the hash of the secret", async () => {
    const url = new URL(await signInAddress(dropbox, secret, origin));
    expect(url.origin).toBe("https://www.dropbox.com");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: "d-key",
      redirect_uri: "https://labels.example/app",
      response_type: "code",
      code_challenge_method: "S256",
      state: "st",
    });
    expect(url.searchParams.get("code_challenge")).toMatch(/^[\w-]{43}$/);
    expect(url.href).not.toContain(secret.verifier);
  });

  it("asks Google for the files this app made and nothing else", async () => {
    const url = new URL(await signInAddress(drive, secret, origin));
    expect(url.searchParams.get("scope")).toBe("https://www.googleapis.com/auth/drive.file");
    expect(url.searchParams.get("response_type")).toBe("token");
  });
});

describe("readReturn", () => {
  const pending = { service: "dropbox", search: "?lang=de", ...secret } as const;

  it("reads a code or a token", () => {
    expect(readReturn(pending, { search: "?code=c&state=st", hash: "" })).toEqual({
      service: "dropbox",
      ok: true,
      code: "c",
      verifier: secret.verifier,
    });
    expect(
      readReturn(
        { ...pending, service: "google" },
        { search: "", hash: "#state=st&access_token=t&expires_in=3599" },
      ),
    ).toEqual({ service: "google", ok: true, token: "t", expiresIn: 3599 });
  });

  it("refuses an answer it didn't ask for", () => {
    for (const search of ["?code=c&state=other", "?code=c"]) {
      expect(readReturn(pending, { search, hash: "" })).toMatchObject({
        ok: false,
        problem: "refused",
      });
    }
  });

  it("knows a no from a failure, and either from just coming back", () => {
    const answer = (search: string) => readReturn(pending, { search, hash: "" });
    expect(answer("?error=access_denied&state=st")).toMatchObject({ problem: "denied" });
    expect(answer("?error=server_error&state=st")).toMatchObject({ problem: "refused" });
    expect(answer("?lang=de")).toBeNull();
  });
});
