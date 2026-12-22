import { describe, it, expect, beforeEach, vi } from "vitest";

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

import Login from "@/app/server/login";
import Register from "@/app/server/register";

const INVALID_INPUT = {
  ok: false,
  error: "Please check the form and try again.",
  code: "invalid_input",
} as const;

const validRegisterInput = {
  fullName: "Ali Veli",
  isStudent: false,
  fromIZTECH: false,
  place: "Izmir, Turkiye",
  phone: "+905551112233",
  email: "ali@example.com",
  password: "secret123",
};

const studentInput = {
  fullName: "Ali Veli",
  isStudent: true,
  schoolNumber: "2023001",
  department: "bilgisayar-muhendisligi",
  fromIZTECH: true,
  phone: "+905551112233",
  email: "ali@example.com",
  password: "secret123",
};

type SignUpArgs = {
  email: string;
  password: string;
  options: { data: Record<string, unknown> };
};

function getSignUpCalls() {
  return serverAuth.authCalls.filter((c) => c.method === "signUp");
}

describe("Giris akisi: login, register, resend", () => {
  beforeEach(() => {
    serverAuth.reset();
    service.reset();
  });

  it("S1: dogru e-posta ve parolayla giris Supabase'e yalniz e-posta ve parola gonderir ve home doner", async () => {
    const result = await Login({
      email: "user@example.com",
      password: "secret123",
      phone: "+905551112233",
      isAdmin: true,
    });

    expect(result).toEqual({ ok: true, next: "home" });
    expect(serverAuth.authCalls).toHaveLength(1);
    expect(serverAuth.authCalls[0].method).toBe("signInWithPassword");
    expect(serverAuth.authCalls[0].args).toHaveLength(1);
    expect(serverAuth.authCalls[0].args[0]).toEqual({
      email: "user@example.com",
      password: "secret123",
    });
    expect(serverAuth.authCalls[0].args[0]).not.toHaveProperty("phone");
    expect(serverAuth.authCalls[0].args[0]).not.toHaveProperty("isAdmin");
  });

  it("S2: bozuk girislerde Supabase cagrilmaz ve invalid_input doner", async () => {
    const badInputs: unknown[] = [
      { password: "secret123" },
      { email: "not-an-email", password: "secret123" },
      { email: "user@example.com", password: "" },
      { email: "user@example.com", password: "x".repeat(73) },
      "user@example.com",
      null,
    ];

    for (const input of badInputs) {
      serverAuth.reset();
      const result = await Login(input);
      expect(result).toEqual(INVALID_INPUT);
      expect(serverAuth.authCalls).toHaveLength(0);
    }
  });

  it("S3: yanlis parolada sabit invalid_credentials mesaji doner, Supabase metni sizmaz", async () => {
    serverAuth.setAuthResponse("signInWithPassword", {
      data: { user: null, session: null },
      error: {
        code: "invalid_credentials",
        message: "Invalid login credentials RAW_SUPABASE_TEXT",
      },
    });

    const result = await Login({
      email: "user@example.com",
      password: "wrong-password",
    });

    expect(result).toEqual({
      ok: false,
      code: "invalid_credentials",
      error: "Email or password is incorrect.",
    });
    expect(JSON.stringify(result)).not.toContain("RAW_SUPABASE_TEXT");
  });

  it("S4: e-postasi onaylanmamis hesapta email_not_confirmed kodu ve mesaji doner", async () => {
    serverAuth.setAuthResponse("signInWithPassword", {
      data: { user: null, session: null },
      error: { code: "email_not_confirmed", message: "Email not confirmed" },
    });

    const result = await Login({
      email: "user@example.com",
      password: "secret123",
    });

    expect(result).toEqual({
      ok: false,
      code: "email_not_confirmed",
      error: "Please confirm your email address first. Check your inbox.",
    });
  });

  it("S5: Supabase istisna firlatirsa login cokmez ve unknown doner", async () => {
    serverAuth.setAuthThrow(
      "signInWithPassword",
      new Error("network down RAW_NETWORK")
    );

    const result = await Login({
      email: "user@example.com",
      password: "secret123",
    });

    expect(result).toEqual({
      ok: false,
      code: "unknown",
      error: "Something went wrong. Please try again.",
    });
    expect(JSON.stringify(result)).not.toContain("RAW_NETWORK");
  });

  it("S6: kayitta fazladan alanlar profile yazilmaz, yalniz bilinen alanlar ve parola haric gider", async () => {
    serverAuth.setDepartments(["bilgisayar-muhendisligi"]);
    serverAuth.setAuthResponse("signUp", {
      data: { user: { id: "u1" }, session: { access_token: "token" } },
      error: null,
    });

    const result = await Register({
      ...studentInput,
      isAdmin: true,
      isSpecial: true,
      receivesEmails: false,
    });

    expect(result).toEqual({ ok: true, next: "home" });
    const calls = getSignUpCalls();
    expect(calls).toHaveLength(1);
    const arg = calls[0].args[0] as SignUpArgs;
    expect(arg.email).toBe("ali@example.com");
    expect(arg.password).toBe("secret123");
    expect(Object.keys(arg).sort()).toEqual(["email", "options", "password"]);
    expect(Object.keys(arg.options).sort()).toEqual(["data"]);
    expect(arg.options.data).toEqual({
      fullName: "Ali Veli",
      isStudent: true,
      fromIZTECH: true,
      schoolNumber: "2023001",
      department: "bilgisayar-muhendisligi",
      phone: "+905551112233",
    });
    expect(Object.keys(arg.options.data).sort()).toEqual(
      [
        "fullName",
        "isStudent",
        "fromIZTECH",
        "schoolNumber",
        "department",
        "phone",
      ].sort()
    );
    expect(arg.options.data).not.toHaveProperty("password");
    expect(arg.options.data).not.toHaveProperty("isAdmin");
    expect(arg.options.data).not.toHaveProperty("isSpecial");
    expect(arg.options.data).not.toHaveProperty("receivesEmails");
  });

  it("S7: ogrenci olmayan okul numarasi/bolum gonderemez, IZTECH bilgisi false olur; IZTECHli ogrencinin yeri yazilmaz", async () => {
    serverAuth.setDepartments(["bilgisayar-muhendisligi"]);
    serverAuth.setAuthResponse("signUp", {
      data: { user: { id: "u1" }, session: { access_token: "token" } },
      error: null,
    });

    const nonStudent = await Register({
      fullName: "Ali Veli",
      isStudent: false,
      schoolNumber: "2023001",
      department: "bilgisayar-muhendisligi",
      fromIZTECH: true,
      place: "Ankara",
      phone: "+905551112233",
      email: "ali@example.com",
      password: "secret123",
    });

    expect(nonStudent).toEqual({ ok: true, next: "home" });
    expect(serverAuth.departmentQueries).toHaveLength(0);
    let arg = getSignUpCalls()[0].args[0] as SignUpArgs;
    expect(arg.options.data).toEqual({
      fullName: "Ali Veli",
      isStudent: false,
      fromIZTECH: false,
      place: "Ankara",
      phone: "+905551112233",
    });
    expect(Object.keys(arg.options.data)).not.toContain("schoolNumber");
    expect(Object.keys(arg.options.data)).not.toContain("department");

    serverAuth.reset();
    serverAuth.setDepartments(["bilgisayar-muhendisligi"]);
    serverAuth.setAuthResponse("signUp", {
      data: { user: { id: "u2" }, session: { access_token: "token" } },
      error: null,
    });

    const iztechStudent = await Register({
      ...studentInput,
      place: "Ankara",
    });

    expect(iztechStudent).toEqual({ ok: true, next: "home" });
    arg = getSignUpCalls()[0].args[0] as SignUpArgs;
    expect(arg.options.data).toEqual({
      fullName: "Ali Veli",
      isStudent: true,
      fromIZTECH: true,
      schoolNumber: "2023001",
      department: "bilgisayar-muhendisligi",
      phone: "+905551112233",
    });
    expect(Object.keys(arg.options.data)).not.toContain("place");
  });

  it("S8: bozuk kayitlarda Supabase'e signUp gitmez ve invalid_input doner", async () => {
    const badInputs: Array<{ label: string; input: unknown }> = [
      {
        label: "soyadsiz isim",
        input: { ...validRegisterInput, fullName: "Ali" },
      },
      {
        label: "6 karakterden kisa parola",
        input: { ...validRegisterInput, password: "12345" },
      },
      {
        label: "okul numarasi bos ogrenci",
        input: { ...studentInput, schoolNumber: "" },
      },
      {
        label: "IZTECH disi kisa yer",
        input: {
          ...validRegisterInput,
          fromIZTECH: false,
          place: "Iz",
        },
      },
      {
        label: "harf iceren telefon",
        input: { ...validRegisterInput, phone: "0555abc1234" },
      },
      {
        label: "100 karakterden uzun isim",
        input: {
          ...validRegisterInput,
          fullName: "Ali " + "V".repeat(101),
        },
      },
    ];

    for (const { label, input } of badInputs) {
      serverAuth.reset();
      serverAuth.setDepartments(["bilgisayar-muhendisligi"]);
      const result = await Register(input);
      expect(result, label).toEqual(INVALID_INPUT);
      expect(getSignUpCalls(), label).toHaveLength(0);
    }
  });

  it("S9: olmayan bolumle kayit reddedilir; var olan bolum slug ile kontrol edilip kayit gecer", async () => {
    serverAuth.setDepartments(["bilgisayar-muhendisligi"]);

    const bad = await Register({
      ...studentInput,
      department: "olmayan-bolum",
    });
    expect(bad).toEqual(INVALID_INPUT);
    expect(serverAuth.departmentQueries).toEqual([
      { slug: "olmayan-bolum" },
    ]);
    expect(getSignUpCalls()).toHaveLength(0);

    serverAuth.reset();
    serverAuth.setDepartments(["bilgisayar-muhendisligi"]);
    serverAuth.setAuthResponse("signUp", {
      data: { user: { id: "u1" }, session: { access_token: "token" } },
      error: null,
    });

    const ok = await Register(studentInput);
    expect(ok).toEqual({ ok: true, next: "home" });
    expect(serverAuth.departmentQueries).toEqual([
      { slug: "bilgisayar-muhendisligi" },
    ]);
    expect(getSignUpCalls()).toHaveLength(1);

    serverAuth.reset();
    serverAuth.setDepartments({ error: { message: "db down" } });

    const err = await Register(studentInput);
    expect(err).toEqual(INVALID_INPUT);
    expect(getSignUpCalls()).toHaveLength(0);
  });

  it("S10: otomatik onayda oturum varsa home, onay acikken oturum yoksa check_email doner", async () => {
    serverAuth.setAuthResponse("signUp", {
      data: { user: { id: "u1" }, session: { access_token: "token" } },
      error: null,
    });
    const autoConfirm = await Register(validRegisterInput);
    expect(autoConfirm).toEqual({ ok: true, next: "home" });

    serverAuth.reset();
    serverAuth.setAuthResponse("signUp", {
      data: {
        user: { id: "u2", identities: [{ id: "identity-1" }] },
        session: null,
      },
      error: null,
    });
    const confirmRequired = await Register(validRegisterInput);
    expect(confirmRequired).toEqual({ ok: true, next: "check_email" });
  });

  it("S11: onay acikken kayitli adres yeni kaydla ayni notr sonucu verir; user_already_exists ve rate limit eslenir", async () => {
    serverAuth.setAuthResponse("signUp", {
      data: {
        user: { id: "new-user", identities: [{ id: "identity-1" }] },
        session: null,
      },
      error: null,
    });
    const fresh = await Register(validRegisterInput);

    serverAuth.reset();
    serverAuth.setAuthResponse("signUp", {
      data: { user: { id: "existing-user", identities: [] }, session: null },
      error: null,
    });
    const existing = await Register(validRegisterInput);

    expect(fresh).toEqual({ ok: true, next: "check_email" });
    expect(existing).toEqual(fresh);

    serverAuth.reset();
    serverAuth.setAuthResponse("signUp", {
      data: { user: null, session: null },
      error: {
        code: "user_already_exists",
        message: "User already registered RAW_SUPABASE",
      },
    });
    const already = await Register(validRegisterInput);
    expect(already).toEqual({
      ok: false,
      code: "user_already_exists",
      error: "This email is already registered.",
    });
    expect(JSON.stringify(already)).not.toContain("RAW_SUPABASE");

    serverAuth.reset();
    serverAuth.setAuthResponse("signUp", {
      data: { user: null, session: null },
      error: {
        code: "email_exists",
        message: "Email exists RAW_SUPABASE",
      },
    });
    const emailExists = await Register(validRegisterInput);
    expect(emailExists).toEqual({
      ok: false,
      code: "user_already_exists",
      error: "This email is already registered.",
    });
    expect(JSON.stringify(emailExists)).not.toContain("RAW_SUPABASE");

    serverAuth.reset();
    serverAuth.setAuthResponse("signUp", {
      data: { user: null, session: null },
      error: {
        code: "over_email_send_rate_limit",
        message: "Rate limit RAW_RATE",
      },
    });
    const limited = await Register(validRegisterInput);
    expect(limited).toEqual({
      ok: false,
      code: "rate_limited",
      error: "Too many attempts. Please wait a few minutes and try again.",
    });
    expect(JSON.stringify(limited)).not.toContain("RAW_RATE");
  });

  it("S12: Supabase istisna firlatirsa register cokmez ve unknown doner", async () => {
    serverAuth.setAuthThrow("signUp", new Error("network down RAW_NETWORK"));

    const result = await Register(validRegisterInput);

    expect(result).toEqual({
      ok: false,
      code: "unknown",
      error: "Something went wrong. Please try again.",
    });
    expect(JSON.stringify(result)).not.toContain("RAW_NETWORK");
  });

  it("S13: resend gecerli e-postada signup turuyle cagrilir; hata olsa bile notr sonuc, rate limit ve gecersiz e-posta ayri", async () => {
    const { default: ResendConfirmation } = await import(
      "@/app/server/resend-confirmation"
    );

    const ok = await ResendConfirmation({ email: "user@example.com" });
    expect(ok).toEqual({ ok: true, next: "check_email" });
    expect(serverAuth.authCalls).toHaveLength(1);
    expect(serverAuth.authCalls[0]).toEqual({
      method: "resend",
      args: [{ type: "signup", email: "user@example.com" }],
    });

    serverAuth.reset();
    serverAuth.setAuthResponse("resend", {
      data: {},
      error: { code: "user_not_found", message: "User not found RAW_SUPABASE" },
    });
    const notFound = await ResendConfirmation({ email: "user@example.com" });
    expect(notFound).toEqual({ ok: true, next: "check_email" });
    expect(JSON.stringify(notFound)).not.toContain("RAW_SUPABASE");

    for (const code of [
      "over_email_send_rate_limit",
      "over_request_rate_limit",
    ]) {
      serverAuth.reset();
      serverAuth.setAuthResponse("resend", {
        data: {},
        error: { code, message: "Rate limit RAW_RATE" },
      });
      const limited = await ResendConfirmation({ email: "user@example.com" });
      expect(limited).toEqual({
        ok: false,
        code: "rate_limited",
        error: "Too many attempts. Please wait a few minutes and try again.",
      });
      expect(JSON.stringify(limited)).not.toContain("RAW_RATE");
    }

    for (const input of [
      { email: "not-an-email" },
      { email: "" },
      {},
      "user@example.com",
      null,
    ]) {
      serverAuth.reset();
      const result = await ResendConfirmation(input);
      expect(result).toEqual(INVALID_INPUT);
      expect(serverAuth.authCalls).toHaveLength(0);
    }
  });
});
