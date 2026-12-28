-- What Lyra Studio opens with. All of it can be edited in Admin.
SET LOCAL lock_timeout = '5s';

INSERT INTO studio_settings
  (name, tagline_en, tagline_tr, address, slot_interval_minutes, min_notice_hours, window_days, change_cutoff_hours)
VALUES
  ('Lyra Studio', 'Modern Wellness & Care Studio', 'Modern Bakım ve İyi Yaşam Stüdyosu', 'Nişantaşı, İstanbul', 15, 2, 60, 24)
ON CONFLICT DO NOTHING;

INSERT INTO business_hours (weekday, closed, open_time, close_time)
SELECT d, false, time '09:00', time '20:00' FROM generate_series(1, 6) AS d
UNION ALL
SELECT 7, true, NULL, NULL
ON CONFLICT DO NOTHING;

INSERT INTO categories (id, name_en, name_tr, sort_order) VALUES
  ('10000000-0000-4000-8000-000000000001', 'Skin Care', 'Cilt Bakımı', 1),
  ('10000000-0000-4000-8000-000000000002', 'Massage', 'Masaj', 2),
  ('10000000-0000-4000-8000-000000000003', 'Hair', 'Saç', 3),
  ('10000000-0000-4000-8000-000000000004', 'Consultation', 'Danışmanlık', 4)
ON CONFLICT DO NOTHING;

INSERT INTO services
  (id, category_id, name_en, name_tr, description_en, description_tr, duration_minutes, price_kurus)
VALUES
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
   'Signature Skin Care', 'İmza Cilt Bakımı',
   'A full facial shaped around what your skin needs that day.',
   'Cildinizin o günkü ihtiyacına göre uygulanan kapsamlı yüz bakımı.', 60, 185000),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001',
   'Express Hydration Facial', 'Hızlı Nem Bakımı',
   'A short facial that brings moisture back to dry or tired skin.',
   'Kuru ve yorgun cilde nemini geri kazandıran kısa bakım.', 30, 95000),
  ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000002',
   'Deep Tissue Massage', 'Derin Doku Masajı',
   'Firm, slow pressure for tight muscles.',
   'Gergin kaslar için yavaş ve güçlü baskılı masaj.', 60, 210000),
  ('20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000002',
   'Relaxing Aromatherapy', 'Aromaterapi Masajı',
   'A gentle massage with scented oils.',
   'Aromatik yağlarla yapılan hafif ve dinlendirici masaj.', 45, 160000),
  ('20000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000003',
   'Precision Haircut & Styling', 'Kesim & Şekillendirme',
   'A cut to suit you, finished with styling.',
   'Size uygun kesim ve ardından şekillendirme.', 45, 120000),
  ('20000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000004',
   'Wellness Consultation', 'Bakım Danışmanlığı',
   'A one-to-one talk to plan the care that suits you.',
   'Size uygun bakımı planlamak için birebir görüşme.', 30, 75000)
ON CONFLICT DO NOTHING;

-- Sample specialists.
INSERT INTO staff (id, name, title_en, title_tr, created_at) VALUES
  ('30000000-0000-4000-8000-000000000001', 'Elif Kaya', 'Skin Care Specialist', 'Cilt Bakım Uzmanı', now()),
  ('30000000-0000-4000-8000-000000000002', 'Deniz Arslan', 'Massage Therapist', 'Masaj Terapisti', now() + interval '1 millisecond'),
  ('30000000-0000-4000-8000-000000000003', 'Can Yılmaz', 'Hair Stylist', 'Saç Stilisti', now() + interval '2 milliseconds'),
  ('30000000-0000-4000-8000-000000000004', 'Selin Aydın', 'Wellness Consultant', 'Bakım Danışmanı', now() + interval '3 milliseconds')
ON CONFLICT DO NOTHING;

INSERT INTO staff_services (staff_id, service_id) VALUES
  ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001'),
  ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002'),
  ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000006'),
  ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000003'),
  ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000004'),
  ('30000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000005'),
  ('30000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000002'),
  ('30000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000004'),
  ('30000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000006')
ON CONFLICT DO NOTHING;

-- Each works a morning and an afternoon with a break between them.
INSERT INTO work_hours (staff_id, weekday, start_time, end_time)
SELECT s.staff_id::uuid, d, s.start_time::time, s.end_time::time
FROM (VALUES
  ('30000000-0000-4000-8000-000000000001', 1, 5, '09:00', '13:00'),
  ('30000000-0000-4000-8000-000000000001', 1, 5, '14:00', '18:00'),
  ('30000000-0000-4000-8000-000000000002', 2, 6, '11:00', '15:00'),
  ('30000000-0000-4000-8000-000000000002', 2, 6, '16:00', '20:00'),
  ('30000000-0000-4000-8000-000000000003', 1, 6, '10:00', '14:00'),
  ('30000000-0000-4000-8000-000000000003', 1, 6, '15:00', '19:00'),
  ('30000000-0000-4000-8000-000000000004', 1, 6, '09:00', '12:00'),
  ('30000000-0000-4000-8000-000000000004', 1, 6, '13:00', '17:00')
) AS s (staff_id, first_day, last_day, start_time, end_time)
CROSS JOIN LATERAL generate_series(s.first_day, s.last_day) AS d
ON CONFLICT DO NOTHING;
