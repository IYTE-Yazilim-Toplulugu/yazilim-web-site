import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  USER_A,
  USER_B,
  ADMIN_USER,
  createTestCluster,
  assertOk,
  assertBlocked,
} from './_harness.mjs';

let cluster = null;

describe('Grup 2 veritabani guvenlik testleri', () => {
  before(() => {
    cluster = createTestCluster('pg-grup2-');
  });

  after(() => {
    cluster?.cleanup();
  });

  test('G01 anon user_infos okurken yetki hatasi alir ve tabloda anon SELECT izni yoktur', () => {
    const [anonRead, privCheck] = cluster.runTx([
      {
        role: 'anon',
        sql: 'SELECT id FROM public.user_infos',
      },
      {
        role: 'postgres',
        sql: `SELECT has_table_privilege('anon', 'public.user_infos', 'SELECT') AS has_select`,
      },
    ]);

    assert.equal(
      anonRead.ok,
      false,
      'anon user_infos okumasi yetki hatasi (42501) dondurmeli, bos sonuc degil'
    );
    assert.equal(anonRead.sqlstate, '42501');
    assertOk(privCheck, 'anon user_infos SELECT izni kontrolu');
    assert.equal(privCheck.rows[0].has_select, false);
  });

  test('G02 anon aktif anketleri gorur pasif anketi gormez; admin pasif anketi de gorur', () => {
    const [anonRes, adminRes] = cluster.runTx([
      {
        role: 'anon',
        sql: 'SELECT id, title, is_active FROM public.surveys ORDER BY id',
      },
      {
        role: 'authenticated',
        sub: ADMIN_USER,
        sql: 'SELECT id, title, is_active FROM public.surveys ORDER BY id',
      },
    ]);

    assertOk(anonRes, 'anon anket okuma');
    assert.deepEqual(
      anonRes.rows.map((r) => r.id),
      [1, 2],
      'anon yalniz aktif anketleri gormeli'
    );

    assertOk(adminRes, 'admin anket okuma');
    assert.deepEqual(
      adminRes.rows.map((r) => r.id),
      [1, 2, 3],
      'admin pasif anketi de gormeli'
    );
  });

  test('G03 anon anonim ve aktif ankete cevap verebilir; ayni cookie ile ikinci kez cevap veremez', () => {
    const cookie = 'survey-1700000000000-anon1';
    const [firstIns, secondIns, checkRows] = cluster.runTx([
      {
        role: 'anon',
        sql: `INSERT INTO public.survey_answers (survey_id, answers, cookie_id) VALUES (1, '{"q1":"evet"}'::jsonb, '${cookie}')`,
      },
      {
        role: 'anon',
        sql: `INSERT INTO public.survey_answers (survey_id, answers, cookie_id) VALUES (1, '{"q1":"tekrar"}'::jsonb, '${cookie}')`,
      },
      {
        role: 'service_role',
        sql: `SELECT survey_id, cookie_id FROM public.survey_answers WHERE cookie_id = '${cookie}'`,
      },
    ]);

    assertOk(firstIns, 'anon ilk anket cevabi');
    assert.equal(firstIns.rowCount, 1);

    assert.equal(secondIns.ok, false, 'ayni cookie ile ikinci cevap reddedilmeli');
    assert.match(secondIns.message ?? '', /already answered/i);

    assertOk(checkRows, 'service_role kontrol');
    assert.equal(checkRows.rows.length, 1);
  });

  test('G04 anon anonim olmayan ankete, pasif ankete veya bir uyenin user_id siyle cevap yazamaz', () => {
    const [nonAnonIns, passiveIns, spoofedUserIns, checkRows] = cluster.runTx([
      {
        role: 'anon',
        sql: `INSERT INTO public.survey_answers (survey_id, answers, cookie_id) VALUES (2, '{"q1":"x"}'::jsonb, 'survey-1700000000000-na1')`,
      },
      {
        role: 'anon',
        sql: `INSERT INTO public.survey_answers (survey_id, answers, cookie_id) VALUES (3, '{"q1":"x"}'::jsonb, 'survey-1700000000000-pa1')`,
      },
      {
        role: 'anon',
        sql: `INSERT INTO public.survey_answers (survey_id, user_id, answers) VALUES (1, '${USER_A}', '{"q1":"spoof"}'::jsonb)`,
      },
      {
        role: 'service_role',
        sql: `SELECT id FROM public.survey_answers WHERE cookie_id IN ('survey-1700000000000-na1', 'survey-1700000000000-pa1') OR user_id = '${USER_A}'`,
      },
    ]);

    assertBlocked(spoofedUserIns, 'anon baska uyenin user_id siyle cevap');
    assertBlocked(nonAnonIns, 'anon anonim olmayan ankete cevap');
    assertBlocked(passiveIns, 'anon pasif ankete cevap');
    assertOk(checkRows, 'service_role kontrol');
    assert.equal(checkRows.rows.length, 0);
  });

  test('G05 uye A baska uyenin user_id siyle veya user_id null ile cevap ekleyemez; kendi adina ekler ve user_name profilden yazilir', () => {
    const [spoofIns, nullUidIns, passiveIns, ownIns, dupIns, checkRows] = cluster.runTx([
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `INSERT INTO public.survey_answers (survey_id, user_id, answers, user_name) VALUES (2, '${USER_B}', '{"q1":"spoof"}'::jsonb, 'Sahte B')`,
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `INSERT INTO public.survey_answers (survey_id, user_id, cookie_id, answers) VALUES (1, NULL, 'survey-1700000000000-authnull', '{"q1":"null-uid"}'::jsonb)`,
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `INSERT INTO public.survey_answers (survey_id, user_id, answers, user_name) VALUES (3, '${USER_A}', '{"q1":"pasif"}'::jsonb, 'Uye A')`,
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `INSERT INTO public.survey_answers (survey_id, user_id, answers, user_name) VALUES (2, '${USER_A}', '{"q1":"ok"}'::jsonb, 'Sahte Isim')`,
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `INSERT INTO public.survey_answers (survey_id, user_id, answers, user_name) VALUES (2, '${USER_A}', '{"q1":"tekrar"}'::jsonb, 'Uye A')`,
      },
      {
        role: 'service_role',
        sql: `SELECT survey_id, user_id, user_name FROM public.survey_answers WHERE survey_id IN (2, 3) OR cookie_id = 'survey-1700000000000-authnull' ORDER BY id`,
      },
    ]);

    assertBlocked(spoofIns, 'uye A tarafindan B user_id ile cevap');
    assertBlocked(nullUidIns, 'uye A tarafindan user_id null ile cevap');
    assertBlocked(passiveIns, 'uye A pasif ankete cevap');
    assertOk(ownIns, 'uye A kendi adina cevap');
    assert.equal(ownIns.rowCount, 1);
    assert.equal(dupIns.ok, false, 'uye A ayni ankete ikinci kez cevap verememeli');
    assert.match(dupIns.message ?? '', /already answered/i);

    assertOk(checkRows, 'service_role kontrol');
    assert.equal(checkRows.rows.length, 1);
    assert.equal(checkRows.rows[0].user_id, USER_A);
    assert.equal(checkRows.rows[0].user_name, 'Uye A');
  });

  test('G06 uye anket cevaplarini okuyamaz; admin hepsini okur', () => {
    const [anonRead, memberRead, adminRead] = cluster.runTx([
      {
        role: 'anon',
        sql: 'SELECT id, survey_id, answers FROM public.survey_answers',
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: 'SELECT id, survey_id, answers FROM public.survey_answers',
      },
      {
        role: 'authenticated',
        sub: ADMIN_USER,
        sql: 'SELECT id, survey_id, answers FROM public.survey_answers',
      },
    ]);

    assertBlocked(anonRead, 'anon anket cevaplari okuma');
    assertBlocked(memberRead, 'uye A anket cevaplari okuma');
    assertOk(adminRead, 'admin anket cevaplari okuma');
    assert.ok(adminRead.rows.length >= 1, 'admin en az bir anket cevabi okumali');
  });

  test('G07 admin duyuru, ayar, etkinlik, bolum, galeri ve anket yonetir; uye hicbirini yapamaz', () => {
    const [
      seedAnn,
      seedCfg,
      // Non-admin member attempts (must all be blocked)
      memAnnIns, memAnnUpd, memAnnDel,
      memCfgIns, memCfgUpd, memCfgDel,
      memEvtIns, memEvtUpd, memEvtDel,
      memDepIns, memDepUpd, memDepDel,
      memGalIns, memGalUpd, memGalDel,
      memSrvIns, memSrvUpd, memSrvDel,
      // Admin operations (must all succeed)
      admAnnIns, admAnnUpd, admAnnDel,
      admCfgIns, admCfgUpd, admCfgDel,
      admEvtIns, admEvtUpd, admEvtDel,
      admDepIns, admDepDel,
      admGalIns, admGalDel,
      admSrvIns, admSrvUpd, admSrvDel,
    ] = cluster.runTx([
      {
        role: 'service_role',
        sql: `INSERT INTO public.announcements (id, title, description) VALUES (100, 'Seed Duyuru', 'Aciklama')`,
      },
      {
        role: 'service_role',
        sql: `INSERT INTO public.configuration (id, key, value) VALUES (100, 'seed_key', '{"a":1}'::jsonb)`,
      },
      // Member attempts
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `INSERT INTO public.announcements (title, description) VALUES ('Uye Duyuru', 'x')`,
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `UPDATE public.announcements SET title = 'Degisti' WHERE id = 100`,
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `DELETE FROM public.announcements WHERE id = 100`,
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `INSERT INTO public.configuration (key, value) VALUES ('uye_key', '{}'::jsonb)`,
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `UPDATE public.configuration SET value = '{"a":2}'::jsonb WHERE id = 100`,
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `DELETE FROM public.configuration WHERE id = 100`,
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `INSERT INTO public.events (title, description, is_published) VALUES ('Uye Etkinlik', 'x', true)`,
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `UPDATE public.events SET title = 'Degisti' WHERE id = 1`,
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `DELETE FROM public.events WHERE id = 1`,
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `INSERT INTO public.departments (name, slug) VALUES ('Uye Bolum', 'uye')`,
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `UPDATE public.departments SET name = 'Degisti' WHERE id = 1`,
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `DELETE FROM public.departments WHERE id = 1`,
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `INSERT INTO public.gallery (uploader_id, title, file_path) VALUES ('${USER_A}', 'Uye Foto', 'g/x.jpg')`,
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `UPDATE public.gallery SET title = 'Degisti' WHERE id = 1`,
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `DELETE FROM public.gallery WHERE id = 1`,
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `INSERT INTO public.surveys (title, is_active) VALUES ('Uye Anket', true)`,
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `UPDATE public.surveys SET title = 'Degisti' WHERE id = 1`,
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `DELETE FROM public.surveys WHERE id = 1`,
      },
      // Admin operations
      {
        role: 'authenticated',
        sub: ADMIN_USER,
        sql: `INSERT INTO public.announcements (id, title, description) VALUES (200, 'Admin Duyuru', 'x')`,
      },
      {
        role: 'authenticated',
        sub: ADMIN_USER,
        sql: `UPDATE public.announcements SET title = 'Admin Duyuru Guncel' WHERE id = 200`,
      },
      {
        role: 'authenticated',
        sub: ADMIN_USER,
        sql: `DELETE FROM public.announcements WHERE id = 200`,
      },
      {
        role: 'authenticated',
        sub: ADMIN_USER,
        sql: `INSERT INTO public.configuration (id, key, value) VALUES (200, 'adm_key', '{}'::jsonb)`,
      },
      {
        role: 'authenticated',
        sub: ADMIN_USER,
        sql: `UPDATE public.configuration SET value = '{"ok":true}'::jsonb WHERE id = 200`,
      },
      {
        role: 'authenticated',
        sub: ADMIN_USER,
        sql: `DELETE FROM public.configuration WHERE id = 200`,
      },
      {
        role: 'authenticated',
        sub: ADMIN_USER,
        sql: `INSERT INTO public.events (id, title, description, is_published) VALUES (200, 'Admin Etkinlik', 'x', false)`,
      },
      {
        role: 'authenticated',
        sub: ADMIN_USER,
        sql: `UPDATE public.events SET is_published = true WHERE id = 200`,
      },
      {
        role: 'authenticated',
        sub: ADMIN_USER,
        sql: `DELETE FROM public.events WHERE id = 200`,
      },
      {
        role: 'authenticated',
        sub: ADMIN_USER,
        sql: `INSERT INTO public.departments (id, name, slug) VALUES (200, 'Admin Bolum', 'adm')`,
      },
      {
        role: 'authenticated',
        sub: ADMIN_USER,
        sql: `DELETE FROM public.departments WHERE id = 200`,
      },
      {
        role: 'authenticated',
        sub: ADMIN_USER,
        sql: `INSERT INTO public.gallery (id, uploader_id, title, file_path) VALUES (200, '${ADMIN_USER}', 'Admin Foto', 'g/adm.jpg')`,
      },
      {
        role: 'authenticated',
        sub: ADMIN_USER,
        sql: `DELETE FROM public.gallery WHERE id = 200`,
      },
      {
        role: 'authenticated',
        sub: ADMIN_USER,
        sql: `INSERT INTO public.surveys (id, title, is_active) VALUES (200, 'Admin Anket', false)`,
      },
      {
        role: 'authenticated',
        sub: ADMIN_USER,
        sql: `UPDATE public.surveys SET is_active = true WHERE id = 200`,
      },
      {
        role: 'authenticated',
        sub: ADMIN_USER,
        sql: `DELETE FROM public.surveys WHERE id = 200`,
      },
    ]);

    assertOk(seedAnn, 'seed announcement');
    assertOk(seedCfg, 'seed configuration');

    assertBlocked(memAnnIns, 'uye duyuru ekleme');
    assertBlocked(memAnnUpd, 'uye duyuru guncelleme');
    assertBlocked(memAnnDel, 'uye duyuru silme');
    assertBlocked(memCfgIns, 'uye ayar ekleme');
    assertBlocked(memCfgUpd, 'uye ayar guncelleme');
    assertBlocked(memCfgDel, 'uye ayar silme');
    assertBlocked(memEvtIns, 'uye etkinlik ekleme');
    assertBlocked(memEvtUpd, 'uye etkinlik guncelleme');
    assertBlocked(memEvtDel, 'uye etkinlik silme');
    assertBlocked(memDepIns, 'uye bolum ekleme');
    assertBlocked(memDepUpd, 'uye bolum guncelleme');
    assertBlocked(memDepDel, 'uye bolum silme');
    assertBlocked(memGalIns, 'uye galeri ekleme');
    assertBlocked(memGalUpd, 'uye galeri guncelleme');
    assertBlocked(memGalDel, 'uye galeri silme');
    assertBlocked(memSrvIns, 'uye anket ekleme');
    assertBlocked(memSrvUpd, 'uye anket guncelleme');
    assertBlocked(memSrvDel, 'uye anket silme');

    assertOk(admAnnIns, 'admin duyuru ekleme');
    assertOk(admAnnUpd, 'admin duyuru guncelleme');
    assert.equal(admAnnUpd.rowCount, 1);
    assertOk(admAnnDel, 'admin duyuru silme');
    assert.equal(admAnnDel.rowCount, 1);

    assertOk(admCfgIns, 'admin ayar ekleme');
    assertOk(admCfgUpd, 'admin ayar guncelleme');
    assert.equal(admCfgUpd.rowCount, 1);
    assertOk(admCfgDel, 'admin ayar silme');
    assert.equal(admCfgDel.rowCount, 1);

    assertOk(admEvtIns, 'admin etkinlik ekleme');
    assertOk(admEvtUpd, 'admin etkinlik guncelleme');
    assert.equal(admEvtUpd.rowCount, 1);
    assertOk(admEvtDel, 'admin etkinlik silme');
    assert.equal(admEvtDel.rowCount, 1);

    assertOk(admDepIns, 'admin bolum ekleme');
    assertOk(admDepDel, 'admin bolum silme');
    assert.equal(admDepDel.rowCount, 1);

    assertOk(admGalIns, 'admin galeri ekleme');
    assertOk(admGalDel, 'admin galeri silme');
    assert.equal(admGalDel.rowCount, 1);

    assertOk(admSrvIns, 'admin anket ekleme');
    assertOk(admSrvUpd, 'admin anket guncelleme');
    assert.equal(admSrvUpd.rowCount, 1);
    assertOk(admSrvDel, 'admin anket silme');
    assert.equal(admSrvDel.rowCount, 1);
  });

  test('G08 anon iletisim formu ve bulten kaydi gonderebilir; uye okuyamaz, admin okur', () => {
    const [
      anonContactIns,
      anonNewsIns,
      memContactRead,
      memNewsRead,
      memContactDel,
      admContactRead,
      admNewsRead,
      admContactDel,
    ] = cluster.runTx([
      {
        role: 'anon',
        sql: `INSERT INTO public.contacts (id, name, email, subject, message) VALUES (100, 'Ziyaretci', 'z@example.test', 'Merhaba', 'Mesaj')`,
      },
      {
        role: 'anon',
        sql: `INSERT INTO public.newsletter_users (email) VALUES ('bulten@example.test')`,
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: 'SELECT id, email FROM public.contacts',
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: 'SELECT id, email FROM public.newsletter_users',
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: 'DELETE FROM public.contacts WHERE id = 100',
      },
      {
        role: 'authenticated',
        sub: ADMIN_USER,
        sql: 'SELECT id, email FROM public.contacts',
      },
      {
        role: 'authenticated',
        sub: ADMIN_USER,
        sql: 'SELECT id, email FROM public.newsletter_users',
      },
      {
        role: 'authenticated',
        sub: ADMIN_USER,
        sql: 'DELETE FROM public.contacts WHERE id = 100',
      },
    ]);

    assertOk(anonContactIns, 'anon iletisim formu gonderme');
    assertOk(anonNewsIns, 'anon bulten kaydi');

    assertBlocked(memContactRead, 'uye iletisim okuma');
    assertBlocked(memNewsRead, 'uye bulten okuma');
    assertBlocked(memContactDel, 'uye iletisim silme');

    assertOk(admContactRead, 'admin iletisim okuma');
    assert.equal(admContactRead.rows.length, 1);
    assertOk(admNewsRead, 'admin bulten okuma');
    assert.equal(admNewsRead.rows.length, 1);
    assertOk(admContactDel, 'admin iletisim silme');
    assert.equal(admContactDel.rowCount, 1);
  });

  test('G09 anon yalniz yayindaki bloglari gorur; yazar kendi taslagini gorur, baska uye gormez, admin gorur', () => {
    const [anonRes, authorRes, otherMemberRes, adminRes] = cluster.runTx([
      {
        role: 'anon',
        sql: 'SELECT id, title FROM public.blogs ORDER BY id',
      },
      {
        role: 'authenticated',
        sub: USER_B,
        sql: 'SELECT id, title FROM public.blogs ORDER BY id',
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: 'SELECT id, title FROM public.blogs ORDER BY id',
      },
      {
        role: 'authenticated',
        sub: ADMIN_USER,
        sql: 'SELECT id, title FROM public.blogs ORDER BY id',
      },
    ]);

    assertOk(anonRes, 'anon blog okuma');
    assert.deepEqual(
      anonRes.rows.map((r) => r.id),
      [1],
      'anon taslak blogu gormemeli'
    );

    assertOk(authorRes, 'yazar blog okuma');
    assert.deepEqual(
      authorRes.rows.map((r) => r.id),
      [1, 2],
      'yazar kendi taslagini gormeli'
    );

    assertOk(otherMemberRes, 'baska uye blog okuma');
    assert.deepEqual(
      otherMemberRes.rows.map((r) => r.id),
      [1],
      'baska uye baskasinin taslagini gormemeli'
    );

    assertOk(adminRes, 'admin blog okuma');
    assert.deepEqual(
      adminRes.rows.map((r) => r.id),
      [1, 2],
      'admin tum bloglari gormeli'
    );
  });

  test('G10 uye yayinda veya baskasi adina blog ekleyemez; kendi adina taslak ekler ve author_name profilden yazilir', () => {
    const [pubIns, pubAtIns, otherAuthorIns, draftIns, checkDraft] = cluster.runTx([
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `INSERT INTO public.blogs (author_id, author_name, title, content, is_published, published_at)
              VALUES ('${USER_A}', 'Uye A', 'Yayinda Saldiri', 'icerik', true, null)`,
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `INSERT INTO public.blogs (author_id, author_name, title, content, is_published, published_at)
              VALUES ('${USER_A}', 'Uye A', 'Tarihli Saldiri', 'icerik', false, now())`,
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `INSERT INTO public.blogs (author_id, author_name, title, content, is_published, published_at)
              VALUES ('${USER_B}', 'Uye B', 'Baskasi Adina', 'icerik', false, null)`,
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `INSERT INTO public.blogs (author_id, author_name, title, content, is_published, published_at)
              VALUES ('${USER_A}', 'Sahte Yazar', 'Kendi Taslagim', 'icerik', false, null)
              RETURNING id, author_id, author_name, is_published`,
      },
      {
        role: 'service_role',
        sql: `SELECT author_id, author_name, title, is_published FROM public.blogs WHERE title = 'Kendi Taslagim'`,
      },
    ]);

    assertBlocked(pubIns, 'uye is_published=true ile blog ekleme');
    assertBlocked(pubAtIns, 'uye published_at dolu blog ekleme');
    assertBlocked(otherAuthorIns, 'uye baskasi adina blog ekleme');

    assertOk(draftIns, 'uye kendi adina taslak blog ekleme');
    assert.equal(draftIns.rows.length, 1);
    assert.equal(draftIns.rows[0].author_name, 'Uye A');

    assertOk(checkDraft, 'service_role taslak kontrol');
    assert.equal(checkDraft.rows.length, 1);
    assert.equal(checkDraft.rows[0].author_name, 'Uye A');
    assert.equal(checkDraft.rows[0].is_published, false);
  });

  test('G11 uye kendi blogunu guncelleyemez; kendi blogunu silebilir, baskasininkini silemez', () => {
    const [ownUpd, checkNotPub, otherDel, ownDel, checkDeleted] = cluster.runTx([
      {
        role: 'authenticated',
        sub: USER_B,
        sql: `UPDATE public.blogs SET is_published = true, title = 'Yayinlandi' WHERE id = 2`,
      },
      {
        role: 'service_role',
        sql: 'SELECT is_published, title FROM public.blogs WHERE id = 2',
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: 'DELETE FROM public.blogs WHERE id = 2',
      },
      {
        role: 'authenticated',
        sub: USER_B,
        sql: 'DELETE FROM public.blogs WHERE id = 2',
      },
      {
        role: 'service_role',
        sql: 'SELECT id FROM public.blogs WHERE id = 2',
      },
    ]);

    assertBlocked(ownUpd, 'uye kendi blogunu guncelleme/yayinlama');
    assertOk(checkNotPub, 'service_role guncelleme kontrol');
    assert.equal(checkNotPub.rows[0].is_published, false);

    assertBlocked(otherDel, 'uye baskasinin blogunu silme');
    assertOk(ownDel, 'uye kendi blogunu silme');
    assert.equal(ownDel.rowCount, 1);

    assertOk(checkDeleted, 'service_role silme kontrol');
    assert.equal(checkDeleted.rows.length, 0);
  });

  test('G12 anon yayinlanmamis etkinligi goremez; admin gorur', () => {
    const [anonRes, memberRes, adminRes] = cluster.runTx([
      {
        role: 'anon',
        sql: 'SELECT id, title FROM public.events ORDER BY id',
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: 'SELECT id, title FROM public.events ORDER BY id',
      },
      {
        role: 'authenticated',
        sub: ADMIN_USER,
        sql: 'SELECT id, title FROM public.events ORDER BY id',
      },
    ]);

    assertOk(anonRes, 'anon etkinlik okuma');
    assert.deepEqual(
      anonRes.rows.map((r) => r.id),
      [1],
      'anon taslak etkinligi gormemeli'
    );

    assertOk(memberRes, 'uye etkinlik okuma');
    assert.deepEqual(
      memberRes.rows.map((r) => r.id),
      [1],
      'uye taslak etkinligi gormemeli'
    );

    assertOk(adminRes, 'admin etkinlik okuma');
    assert.deepEqual(
      adminRes.rows.map((r) => r.id),
      [1, 2],
      'admin tum etkinlikleri gormeli'
    );
  });

  test('G13 uye kendi adina etkinlige kaydolabilir, baskasi adina veya anon kaydolamaz; uye okuyamaz, admin okur', () => {
    const [ownReg, spoofReg, anonReg, memberRead, adminRead] = cluster.runTx([
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `INSERT INTO public.event_registers (user_id, event_id) VALUES ('${USER_A}', 1)`,
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: `INSERT INTO public.event_registers (user_id, event_id) VALUES ('${USER_B}', 1)`,
      },
      {
        role: 'anon',
        sql: `INSERT INTO public.event_registers (user_id, event_id) VALUES ('${USER_B}', 1)`,
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: 'SELECT id, user_id, event_id FROM public.event_registers',
      },
      {
        role: 'authenticated',
        sub: ADMIN_USER,
        sql: 'SELECT id, user_id, event_id FROM public.event_registers',
      },
    ]);

    assertOk(ownReg, 'uye kendi adina etkinlik kaydi');
    assert.equal(ownReg.rowCount, 1);

    assertBlocked(spoofReg, 'uye baskasi adina etkinlik kaydi');
    assertBlocked(anonReg, 'anon etkinlik kaydi');
    assertBlocked(memberRead, 'uye etkinlik kayitlarini okuma');

    assertOk(adminRead, 'admin etkinlik kayitlarini okuma');
    assert.equal(adminRead.rows.length, 1);
    assert.equal(adminRead.rows[0].user_id, USER_A);
  });

  test('G14 is_admin() anona ve uyeye false, admine true doner; SECURITY DEFINER, search_path sabit ve anon+authenticated EXECUTE izinlidir', () => {
    const [anonRes, memberRes, adminRes, metaRes] = cluster.runTx([
      {
        role: 'anon',
        sql: 'SELECT public.is_admin() AS is_admin',
      },
      {
        role: 'authenticated',
        sub: USER_A,
        sql: 'SELECT public.is_admin() AS is_admin',
      },
      {
        role: 'authenticated',
        sub: ADMIN_USER,
        sql: 'SELECT public.is_admin() AS is_admin',
      },
      {
        role: 'postgres',
        sql: `
          SELECT p.prosecdef,
                 p.proconfig,
                 has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec,
                 has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_exec
          FROM pg_proc p
          JOIN pg_namespace n ON n.oid = p.pronamespace
          WHERE n.nspname = 'public' AND p.proname = 'is_admin'
        `,
      },
    ]);

    assertOk(anonRes, 'anon is_admin()');
    assert.equal(anonRes.rows[0].is_admin, false);

    assertOk(memberRes, 'uye is_admin()');
    assert.equal(memberRes.rows[0].is_admin, false);

    assertOk(adminRes, 'admin is_admin()');
    assert.equal(adminRes.rows[0].is_admin, true);

    assertOk(metaRes, 'is_admin() pg_proc kontrolu');
    assert.equal(metaRes.rows.length, 1, 'public.is_admin() tanimli olmali');
    assert.equal(metaRes.rows[0].prosecdef, true, 'is_admin() SECURITY DEFINER olmali');
    assert.ok(
      Array.isArray(metaRes.rows[0].proconfig) &&
        metaRes.rows[0].proconfig.some((c) => /^search_path\s*=\s*(""|''|)$/.test(c)),
      `is_admin() search_path sabiti bos olmali, gelen: ${JSON.stringify(metaRes.rows[0].proconfig)}`
    );
    assert.equal(metaRes.rows[0].anon_exec, true, 'anon is_admin() EXECUTE iznine sahip olmali');
    assert.equal(metaRes.rows[0].auth_exec, true, 'authenticated is_admin() EXECUTE iznine sahip olmali');
  });

  test('G15 migrationlardan sonra user_infos disinda hicbir politika user_infos tablosuna dogrudan bakmaz', () => {
    const [res] = cluster.runTx([
      {
        role: 'postgres',
        sql: `
          SELECT tablename, policyname, qual, with_check
          FROM pg_policies
          WHERE schemaname = 'public'
            AND tablename <> 'user_infos'
            AND (
              coalesce(qual, '') ILIKE '%user_infos%'
              OR coalesce(with_check, '') ILIKE '%user_infos%'
            )
          ORDER BY tablename, policyname
        `,
      },
    ]);

    assertOk(res, 'pg_policies user_infos taramasi');
    assert.deepEqual(
      res.rows,
      [],
      `user_infos tablosuna dogrudan bakan politikalar kalmamali: ${res.rows.map((r) => `${r.tablename}.${r.policyname}`).join(', ')}`
    );
  });

  test('G16 butun migrationlar sirayla ikinci kez calistirilinca hata vermez ve politika/izin durumu ayni kalir', () => {
    const beforeState = cluster.snapshotSecurityState();
    assert.doesNotThrow(() => {
      cluster.applyAllMigrations();
    }, 'migrationlar ikinci kez calisirken hata vermemeli');
    const afterState = cluster.snapshotSecurityState();
    assert.deepEqual(afterState, beforeState);
  });
});
