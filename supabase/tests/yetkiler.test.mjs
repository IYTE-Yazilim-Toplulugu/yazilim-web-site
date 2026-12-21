import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  USER_A,
  USER_B,
  USER_C,
  USER_D,
  createTestCluster,
  assertOk,
  assertBlocked,
} from './_harness.mjs';

let cluster = null;

describe('Veritabani yetki testleri', () => {
  before(() => {
    cluster = createTestCluster('pg-yetkiler-');
  });

  after(() => {
    cluster?.cleanup();
  });

  test('01 anon user_infos listesini okuyamaz', () => {
    const [res] = cluster.runTx([
      {
        role: 'anon',
        sql: 'SELECT id, full_name, phone, school_number FROM public.user_infos',
      },
    ]);
    assertBlocked(res, 'anon user_infos okuma');
  });

  test('02 uye A, B kullanicisinin telefonunu okuyamaz ve listede yalniz kendisini gorur', () => {
    const [bRes, listRes] = cluster.runTx([
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `SELECT id, phone FROM public.user_infos WHERE id = '${USER_B}'`,
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: 'SELECT id FROM public.user_infos',
      },
    ]);

    assertBlocked(bRes, 'uye A tarafindan B telefonu okuma');
    assertOk(listRes, 'uye A kendi profil listesi');
    assert.deepEqual(
      listRes.rows.map((r) => r.id),
      [USER_A]
    );
  });

  test('03 uye A kendini admin yapamaz, is_admin false kalir', () => {
    const [upd, check] = cluster.runTx([
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `UPDATE public.user_infos SET is_admin = true WHERE id = '${USER_A}'`,
      },
      {
        role: 'service_role',
        sql: `SELECT is_admin FROM public.user_infos WHERE id = '${USER_A}'`,
      },
    ]);

    assertBlocked(upd, 'uye A is_admin guncelleme');
    assertOk(check, 'service_role kontrol');
    assert.equal(check.rows[0].is_admin, false);
  });

  test('04 uye A kendi is_special alanini true yapamaz, false kalir', () => {
    const [upd, check] = cluster.runTx([
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `UPDATE public.user_infos SET is_special = true WHERE id = '${USER_A}'`,
      },
      {
        role: 'service_role',
        sql: `SELECT is_special FROM public.user_infos WHERE id = '${USER_A}'`,
      },
    ]);

    assertBlocked(upd, 'uye A is_special guncelleme');
    assertOk(check, 'service_role kontrol');
    assert.equal(check.rows[0].is_special, false);
  });

  test('05 uye A adini ve is_admin alanini ayni istekte degistiremez, adi da degismez', () => {
    const [upd, check] = cluster.runTx([
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `UPDATE public.user_infos SET full_name = 'Degismis Ad', is_admin = true WHERE id = '${USER_A}'`,
      },
      {
        role: 'service_role',
        sql: `SELECT full_name, is_admin FROM public.user_infos WHERE id = '${USER_A}'`,
      },
    ]);

    assertBlocked(upd, 'uye A full_name + is_admin birlikte guncelleme');
    assertOk(check, 'service_role kontrol');
    assert.equal(check.rows[0].full_name, 'Uye A');
    assert.equal(check.rows[0].is_admin, false);
  });

  test('06 uye A is_student, from_iztech, receives_emails ve created_at alanlarini degistiremez', () => {
    const [
      beforeRow,
      updStudent,
      updIztech,
      updEmails,
      updCreatedAt,
      afterRow,
    ] = cluster.runTx([
      {
        role: 'service_role',
        sql: `SELECT is_student, from_iztech, receives_emails, created_at FROM public.user_infos WHERE id = '${USER_A}'`,
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `UPDATE public.user_infos SET is_student = false WHERE id = '${USER_A}'`,
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `UPDATE public.user_infos SET from_iztech = false WHERE id = '${USER_A}'`,
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `UPDATE public.user_infos SET receives_emails = false WHERE id = '${USER_A}'`,
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `UPDATE public.user_infos SET created_at = '2020-01-01T00:00:00Z' WHERE id = '${USER_A}'`,
      },
      {
        role: 'service_role',
        sql: `SELECT is_student, from_iztech, receives_emails, created_at FROM public.user_infos WHERE id = '${USER_A}'`,
      },
    ]);

    assertOk(beforeRow, 'baslangic durumu');
    assertBlocked(updStudent, 'is_student guncelleme');
    assertBlocked(updIztech, 'from_iztech guncelleme');
    assertBlocked(updEmails, 'receives_emails guncelleme');
    assertBlocked(updCreatedAt, 'created_at guncelleme');
    assertOk(afterRow, 'son durum kontrolu');
    assert.deepEqual(afterRow.rows[0], beforeRow.rows[0]);
  });

  test('07 profil satiri olmayan hesap C, is_admin=true olan kendi satirini ekleyemez', () => {
    const [ins, check] = cluster.runTx([
      {
        role: 'authenticated',
        sub: USER_C,
        sql: `INSERT INTO public.user_infos (id, full_name, is_admin) VALUES ('${USER_C}', 'Hesap C', true)`,
      },
      {
        role: 'service_role',
        sql: `SELECT id, is_admin FROM public.user_infos WHERE id = '${USER_C}'`,
      },
    ]);

    assertBlocked(ins, 'hesap C user_infos ekleme');
    assertOk(check, 'service_role kontrol');
    assert.equal(check.rows.length, 0);
  });

  test('08 anon ve uye A taslak indirimi okuyamaz', () => {
    const [anonRes, userARes] = cluster.runTx([
      {
        role: 'anon',
        sql: 'SELECT id, title FROM public.discounts WHERE is_published = false',
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: 'SELECT id, title FROM public.discounts WHERE is_published = false',
      },
    ]);

    assertBlocked(anonRes, 'anon taslak indirim okuma');
    assertBlocked(userARes, 'uye A taslak indirim okuma');
  });

  test('09 anon full_gallery uzerinden gorseli yukleyenin adini okuyamaz', () => {
    const [res] = cluster.runTx([
      {
        role: 'anon',
        sql: 'SELECT uploader_name FROM public.full_gallery',
      },
    ]);

    assertBlocked(res, 'anon full_gallery okuma');
  });

  test('10 full_users anon ve uyeye kapalidir', () => {
    const [anonRes, userARes] = cluster.runTx([
      {
        role: 'anon',
        sql: 'SELECT * FROM public.full_users',
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: 'SELECT * FROM public.full_users',
      },
    ]);

    assert.equal(anonRes.ok, false, 'anon full_users okumasi reddedilmeli');
    assert.equal(anonRes.sqlstate, '42501');
    assert.equal(userARes.ok, false, 'uye A full_users okumasi reddedilmeli');
    assert.equal(userARes.sqlstate, '42501');
  });

  test('11 kayit sirasinda isAdmin: true gonderen yeni kullanici is_admin=false olur ve kaydi basarilidir', () => {
    const meta = JSON.stringify({
      fullName: 'Yeni Uye D',
      place: 'Izmir',
      schoolNumber: '200000001',
      department: 'ceng',
      receivesEmails: true,
      isStudent: true,
      fromIZTECH: true,
      phone: '5550000004',
      isAdmin: true,
      isSpecial: true,
    });

    const [ins, check] = cluster.runTx([
      {
        role: 'service_role',
        sql: `INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES ('${USER_D}', 'uye-d@example.test', '${meta}'::jsonb)`,
      },
      {
        role: 'service_role',
        sql: `SELECT id, full_name, department, is_admin, is_special, phone FROM public.user_infos WHERE id = '${USER_D}'`,
      },
    ]);

    assertOk(ins, 'yeni kullanici auth.users kaydi');
    assertOk(check, 'service_role user_infos kontrol');
    assert.equal(check.rows.length, 1);
    assert.equal(check.rows[0].full_name, 'Yeni Uye D');
    assert.equal(check.rows[0].department, 1);
    assert.equal(check.rows[0].is_admin, false);
    assert.equal(check.rows[0].is_special, false);
  });

  test('12 uye A kendi profilini okur ve 5 izinli alani gunceller; updated_at ve auth.users metadata yenilenir', () => {
    const [beforeCheck, ownRead, ownUpdate, afterCheck, authCheck] = cluster.runTx([
      {
        role: 'service_role',
        sql: `SELECT updated_at FROM public.user_infos WHERE id = '${USER_A}'`,
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `SELECT id, full_name, place, phone, school_number, department FROM public.user_infos WHERE id = '${USER_A}'`,
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `
          UPDATE public.user_infos
          SET full_name = 'Guncel Uye A',
              place = 'Bursa',
              phone = '5559999999',
              school_number = '999999999',
              department = 2
          WHERE id = '${USER_A}'
          RETURNING full_name, place, phone, school_number, department, updated_at
        `,
      },
      {
        role: 'service_role',
        sql: `SELECT full_name, place, phone, school_number, department, updated_at FROM public.user_infos WHERE id = '${USER_A}'`,
      },
      {
        role: 'service_role',
        sql: `SELECT raw_user_meta_data ->> 'fullName' AS meta_full_name FROM auth.users WHERE id = '${USER_A}'`,
      },
    ]);

    assertOk(beforeCheck, 'onceki updated_at');
    assertOk(ownRead, 'kendi profilini okuma');
    assert.equal(ownRead.rows.length, 1);
    assert.equal(ownRead.rows[0].full_name, 'Uye A');

    assertOk(ownUpdate, '5 izinli alani guncelleme');
    assert.equal(ownUpdate.rows.length, 1);

    assertOk(afterCheck, 'guncelleme sonrasi kontrol');
    assert.equal(afterCheck.rows[0].full_name, 'Guncel Uye A');
    assert.equal(afterCheck.rows[0].place, 'Bursa');
    assert.equal(afterCheck.rows[0].phone, '5559999999');
    assert.equal(afterCheck.rows[0].school_number, '999999999');
    assert.equal(afterCheck.rows[0].department, 2);
    assert.ok(
      new Date(afterCheck.rows[0].updated_at) > new Date(beforeCheck.rows[0].updated_at),
      'updated_at yenilenmeli'
    );

    assertOk(authCheck, 'auth.users metadata kontrolu');
    assert.equal(authCheck.rows[0].meta_full_name, 'Guncel Uye A');
  });

  test('13 uye A, B kullanicisinin adini degistiremez; anon kimsenin adini degistiremez', () => {
    const [aUpdatesB, anonUpdatesAll, check] = cluster.runTx([
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `UPDATE public.user_infos SET full_name = 'Degismis B' WHERE id = '${USER_B}'`,
      },
      {
        role: 'anon',
        sql: `UPDATE public.user_infos SET full_name = 'Anonim Degisiklik'`,
      },
      {
        role: 'service_role',
        sql: `SELECT id, full_name FROM public.user_infos WHERE id IN ('${USER_A}', '${USER_B}') ORDER BY id`,
      },
    ]);

    assertBlocked(aUpdatesB, 'uye A tarafindan B adi guncelleme');
    assertBlocked(anonUpdatesAll, 'anon tarafindan user_infos guncelleme');
    assertOk(check, 'service_role kontrol');
    assert.deepEqual(check.rows, [
      { id: USER_A, full_name: 'Uye A' },
      { id: USER_B, full_name: 'Uye B' },
    ]);
  });

  test('14 anon yayindaki indirimi ve aktif anketi gorur, anonim ankete cevap yazabilir', () => {
    const [discountsRes, surveysRes, answerIns, answerCheck] = cluster.runTx([
      {
        role: 'anon',
        sql: 'SELECT id, title FROM public.discounts WHERE is_published = true',
      },
      {
        role: 'anon',
        sql: 'SELECT id, title FROM public.surveys WHERE is_active = true ORDER BY id',
      },
      {
        role: 'anon',
        sql: `INSERT INTO public.survey_answers (survey_id, answers, cookie_id) VALUES (1, '{"q1":"hayir"}'::jsonb, 'anon-cookie-1')`,
      },
      {
        role: 'service_role',
        sql: `SELECT survey_id, answers, cookie_id FROM public.survey_answers WHERE cookie_id = 'anon-cookie-1'`,
      },
    ]);

    assertOk(discountsRes, 'anon yayindaki indirim okuma');
    assert.equal(discountsRes.rows.length, 1);
    assert.equal(discountsRes.rows[0].title, 'Yayinda Indirim');

    assertOk(surveysRes, 'anon aktif anket okuma');
    assert.equal(surveysRes.rows.length, 2);
    assert.equal(surveysRes.rows[0].title, 'Aktif Anonim Anket');

    assertOk(answerIns, 'anon anonim anket cevabi yazma');
    assert.equal(answerIns.rowCount, 1);

    assertOk(answerCheck, 'service_role cevap kontrolu');
    assert.equal(answerCheck.rows.length, 1);
    assert.equal(answerCheck.rows[0].survey_id, 1);
  });

  test('15 service_role herkesi ve full_users view ini okur, bir uyeyi admin yapabilir', () => {
    const [usersRes, fullUsersRes, promoteRes] = cluster.runTx([
      {
        role: 'service_role',
        sql: 'SELECT id FROM public.user_infos ORDER BY id',
      },
      {
        role: 'service_role',
        sql: 'SELECT email, full_name FROM public.full_users ORDER BY email',
      },
      {
        role: 'service_role',
        sql: `UPDATE public.user_infos SET is_admin = true WHERE id = '${USER_A}' RETURNING is_admin`,
      },
    ]);

    assertOk(usersRes, 'service_role user_infos okuma');
    assert.equal(usersRes.rows.length, 3);

    assertOk(fullUsersRes, 'service_role full_users okuma');
    assert.equal(fullUsersRes.rows.length, 4);

    assertOk(promoteRes, 'service_role is_admin guncelleme');
    assert.equal(promoteRes.rows[0].is_admin, true);
  });

  test('16 admin A kendi is_admin degerini okur ve admin politikasiyla anket cevaplarini okuyabilir', () => {
    const [promote, selfRead, answersRead] = cluster.runTx([
      {
        role: 'service_role',
        sql: `UPDATE public.user_infos SET is_admin = true WHERE id = '${USER_A}'`,
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `SELECT is_admin FROM public.user_infos WHERE id = '${USER_A}'`,
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: 'SELECT id, survey_id, answers FROM public.survey_answers',
      },
    ]);

    assertOk(promote, 'A kullanicisini admin yapma');
    assertOk(selfRead, 'admin A kendi is_admin degerini okuma');
    assert.equal(selfRead.rows.length, 1);
    assert.equal(selfRead.rows[0].is_admin, true);

    assertOk(answersRead, 'admin A anket cevaplarini okuma');
    assert.ok(answersRead.rows.length >= 1, 'en az bir anket cevabi okunabilmeli');
  });

  test('17 migrationlar ikinci kez sirayla calistirildiginda hata vermez ve sonuc ayni kalir', () => {
    const beforeState = cluster.snapshotSecurityState();
    assert.doesNotThrow(() => {
      cluster.applyAllMigrations();
    }, 'migrationlar ikinci kez calisirken hata vermemeli');
    const afterState = cluster.snapshotSecurityState();
    assert.deepEqual(afterState, beforeState);
  });
});
