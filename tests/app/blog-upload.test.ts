import { describe, it, expect, beforeEach, vi } from "vitest";
import { makeUser } from "./_mocks";

const { serverAuth, service } = await vi.hoisted(async () => {
  const mocks = await import("./_mocks");
  return {
    serverAuth: mocks.createMockServerAuth(),
    service: mocks.createMockServiceSupabase(),
  };
});

vi.mock("next/headers", () => ({
  cookies: async () => ({ getAll: () => [], set: () => {} }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createServer: () => serverAuth.createServer(),
}));

vi.mock("@/lib/supabase/supabase", () => ({
  default: service.client,
}));

import BlogImageUpload from "@/app/blog/(server)/blog_image_upload";

describe("Senaryo 22: Blog resmi yukleme (app/blog/(server)/blog_image_upload)", () => {
  const memberUser = makeUser({
    id: "11111111-1111-1111-1111-111111111111",
  });

  beforeEach(() => {
    serverAuth.reset();
    service.reset();
  });

  it("giris yapmamis kisi resim yukleyemez ve depolamaya dokunulmaz", async () => {
    serverAuth.setUser(null);
    const png = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "ok.png", {
      type: "image/png",
    });

    await expect(BlogImageUpload(png)).rejects.toThrow("UNAUTHENTICATED");
    expect(service.storageCalls).toHaveLength(0);
  });

  it("uye HTML, SVG, bos veya 5 MB tan buyuk dosya yukleyemez (INVALID_FILE) ve depolamaya dokunulmaz", async () => {
    serverAuth.setUser(memberUser);

    const htmlFile = new File(["<script>alert(1)</script>"], "evil.html", {
      type: "text/html",
    });
    const svgFile = new File(['<svg onload="alert(1)"/>'], "evil.svg", {
      type: "image/svg+xml",
    });
    const emptyFile = new File([], "empty.png", {
      type: "image/png",
    });
    const hugeFile = new File(
      [new Uint8Array(5 * 1024 * 1024 + 1)],
      "huge.png",
      { type: "image/png" }
    );

    for (const badFile of [htmlFile, svgFile, emptyFile, hugeFile]) {
      const res = await BlogImageUpload(badFile);
      expect(res).toEqual({
        filepath: null,
        error: { message: "INVALID_FILE" },
      });
    }

    const nonBlobRes = await BlogImageUpload(null as unknown as File);
    expect(nonBlobRes).toEqual({
      filepath: null,
      error: { message: "INVALID_FILE" },
    });

    expect(service.storageCalls).toHaveLength(0);
  });

  it("uyenin .html adli ama PNG turundeki dosyasi .png uzantisiyla ve image/png turuyle kaydedilir", async () => {
    serverAuth.setUser(memberUser);
    const disguisedPng = new File(
      [new Uint8Array([0x89, 0x50, 0x4e, 0x47])],
      "shell.html",
      { type: "image/png" }
    );

    const res = await BlogImageUpload(disguisedPng);

    expect(res.error).toBeNull();
    expect(res.filepath).toMatch(/\.png$/);
    expect(res.filepath).not.toMatch(/\.html$/);

    expect(service.storageCalls).toHaveLength(1);
    expect(service.storageCalls[0]).toMatchObject({
      bucket: "blog-images",
      op: "upload",
      options: { contentType: "image/png" },
    });
    expect(service.storageCalls[0].path).toMatch(/\.png$/);
  });
});
