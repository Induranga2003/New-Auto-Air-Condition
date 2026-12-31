-- ============================================================================
-- New Auto Air Condition CMS - Initial Seed Data
-- Run after 001_initial_schema.sql and 002_rls_and_storage.sql
-- ============================================================================

-- 1. Business Settings
insert into public.business_settings (
  id,
  business_name,
  tagline,
  description,
  years_experience,
  phone_primary,
  phone_secondary,
  whatsapp_number,
  email,
  address_line,
  city,
  country,
  service_areas,
  google_maps_url,
  google_maps_embed_url,
  google_reviews_url,
  facebook_url,
  website_url,
  logo_url,
  closed_on_sundays,
  closed_on_poya_days,
  poya_notice,
  temp_closed,
  seo_title,
  seo_description,
  seo_keywords,
  og_image_url
) values (
  1,
  'New Auto Air Condition',
  'Vehicle air conditioning specialist · 30+ years experience · Gampaha',
  'For over 30 years, New Auto Air Condition has specialized in accurate car A/C repair and maintenance in Gampaha. From R134a gas refilling and refrigerant leak repair to compressor rebuilds and dashboard evaporator replacement, we diagnose the real fault first before recommending repairs.',
  '30+',
  '077 663 5799',
  '033 222 8492',
  '94776635799',
  'newautoaircondition@gmail.com',
  '313/42, Walawwatta',
  'Gampaha',
  'Sri Lanka',
  'Miriswatta, Yakkala, Ganemulla, Kadawatha, Kirillawala, Nittambuwa, Weliweriya, Balummahara, Udugampola',
  'https://www.google.com/maps/dir/?api=1&destination=7.0778561,80.0170332',
  'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3961.0!2d80.0144583!3d7.0778561!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3ae2fdf661cb6ca7%3A0x824b608a863c44bc!2sNew%20Auto%20Air%20Condition!5e0!3m2!1sen!2slk!4v1707700000000!5m2!1sen!2slk',
  'https://www.google.com/maps/place/New+Auto+Air+Condition/@7.0778561,80.0170332,17z/data=!4m8!3m7!1s0x3ae2fdf661cb6ca7:0x824b608a863c44bc!8m2!3d7.0778561!4d80.0170332!9m1!1b1!16s%2Fg%2F11fst1xfg4',
  'https://www.facebook.com/profile.php?id=61579727490922',
  'https://newautoac.lk',
  '/assets/logo.png',
  true,
  true,
  'Closed on Poya Days',
  false,
  'New Auto Air Condition | Car AC Repair & Gas Refill Gampaha',
  'Car AC repair & R134a gas refill in Gampaha with 30+ years experience. Leak repair, compressor & evaporator service near Miriswatta & Yakkala. Call 077 663 5799.',
  'Auto AC Repair Gampaha, Car AC Repair Gampaha, Car AC Service Gampaha, Car AC Gas Refill Gampaha, Vehicle Air Conditioning Specialist Gampaha, Car AC Compressor Repair, Car AC Leak Repair, Car AC Evaporator Replacement, R134a Gas Refill, Vehicle AC Maintenance',
  'https://newautoac.lk/og-image.jpg'
)
on conflict (id) do nothing;

-- 2. Business Hours (Mon=1..Sat=6 open 08:30-17:00, Sun=0 closed)
insert into public.business_hours (day_of_week, day_name, short_name, is_open, open_time, close_time, note, sort_order)
values
  (1, 'Monday',    'Mon', true,  '08:30:00', '17:00:00', '', 1),
  (2, 'Tuesday',   'Tue', true,  '08:30:00', '17:00:00', '', 2),
  (3, 'Wednesday', 'Wed', true,  '08:30:00', '17:00:00', '', 3),
  (4, 'Thursday',  'Thu', true,  '08:30:00', '17:00:00', '', 4),
  (5, 'Friday',    'Fri', true,  '08:30:00', '17:00:00', '', 5),
  (6, 'Saturday',  'Sat', true,  '08:30:00', '17:00:00', '', 6),
  (0, 'Sunday',    'Sun', false, '08:30:00', '17:00:00', 'Closed on Sundays', 7)
on conflict (day_of_week) do nothing;

-- 3. Homepage Content
insert into public.homepage_content (
  id,
  hero_eyebrow,
  hero_heading,
  hero_heading_accent,
  hero_description,
  hero_banner_url,
  hero_banner_alt,
  hero_primary_cta_label,
  hero_primary_cta_href,
  hero_secondary_cta_label,
  hero_secondary_cta_href,
  hero_explore_label,
  about_eyebrow,
  about_heading,
  about_description,
  about_cta_label,
  services_eyebrow,
  services_heading,
  services_description,
  feature_eyebrow,
  feature_heading,
  feature_description,
  feature_image_url,
  feature_image_alt,
  feature_image_caption,
  gallery_eyebrow,
  gallery_heading,
  gallery_description,
  area_eyebrow,
  area_heading,
  area_description
) values (
  1,
  'Vehicle air conditioning specialist · 30+ years experience · Gampaha',
  'Professional Car AC Repair &',
  'Gas Refill in Gampaha.',
  'Dedicated auto air conditioning diagnostics, R134a gas refilling, leak detection, compressor repairs, evaporator replacement and maintenance for all vehicle makes.',
  '/assets/images/hero-bay.jpg',
  'Vehicles being serviced at New Auto Air Condition workshop in Walawwatta, Gampaha',
  'Call 077 663 5799',
  'tel:+94776635799',
  'Book on WhatsApp',
  '#booking',
  'Explore services',
  'New Auto Air Condition · Gampaha',
  '30+ years of dedicated vehicle air conditioning expertise.',
  'For over 30 years, New Auto Air Condition has specialized in accurate car A/C repair and maintenance in Gampaha. From R134a gas refilling and refrigerant leak repair to compressor rebuilds and dashboard evaporator replacement, we diagnose the real fault first before recommending repairs.',
  'Visit or contact our Gampaha workshop',
  'Auto A/C Services',
  'Complete vehicle air conditioning repair & maintenance.',
  'Specialized auto A/C care for sedans, hatchbacks, SUVs, hybrids, vans and commercial vehicles.',
  'A considered approach',
  'We start by finding the real cooling issue.',
  'Whether your car A/C is blowing warm air, losing gas repeatedly, or making compressor noise, topping up gas without checking the system only delays the fault. We inspect pressures, hoses, coils, and compressors so you know what actually needs attention.',
  '/assets/images/hero-gauges.jpg',
  'Dual A/C manifold pressure gauges connected to a Toyota sedan for gas checking in Gampaha',
  'Pressure checks before refilling refrigerant.',
  'Workshop gallery',
  'Real automotive A/C work across makes and models.',
  'Tap any photo to view full size — from R134a gas refilling and compressor repairs to passenger cars, SUVs, vans, and commercial trucks.',
  'Service area',
  'Car A/C service for Gampaha and nearby towns.',
  'Our single workshop is located at 313/42, Walawwatta, Gampaha, making it convenient for drivers visiting from Miriswatta, Yakkala, Ganemulla, Kadawatha, Kirillawala, Nittambuwa, Weliweriya, Balummahara and Udugampola. Call before visiting if you need route guidance.'
)
on conflict (id) do nothing;

-- 4. Services (5 core services matching existing public website)
insert into public.services (
  title, slug, short_description, full_description, price_label, image_url, image_alt, page_url, whatsapp_service_name, display_order, is_visible, is_featured, seo_title, seo_description
) values
(
  'Car A/C Inspection & Repair',
  'car-ac-repair',
  'Complete troubleshooting for weak, warm or intermittent cabin cooling in Gampaha.',
  'Accurate automotive air conditioning diagnostics, mechanical and electrical repair, condenser cleaning, and preventive vehicle A/C maintenance for cars, SUVs, hybrids, and vans.',
  'Inspection & Estimate',
  '/assets/images/suv-sedan-bay.jpg',
  'Vehicles receiving car AC repair and diagnostics at New Auto Air Condition in Gampaha',
  './car-ac-repair/',
  'Vehicle A/C inspection & repair',
  1, true, true,
  'Car AC Repair in Gampaha | New Auto Air Condition',
  'Car AC repair & auto AC diagnostics in Gampaha with 30+ years experience. Warm air checks, electrical repair & maintenance near Miriswatta & Yakkala.'
),
(
  'Car A/C Gas Refill (R134a)',
  'car-ac-gas-refill',
  'Vacuum evacuation and accurate R134a refrigerant refilling after pressure inspection.',
  'Vacuum evacuation to remove moisture and air, pressure testing, and controlled R134a refrigerant recharging.',
  'Based on vehicle capacity',
  '/assets/images/gas-refill-r134a.jpg',
  'Car connected to AC pressure gauges and R134a refrigerant cylinder in Gampaha',
  './car-ac-gas-refill/',
  'A/C gas refilling',
  2, true, true,
  'Car AC Gas Refill (R134a) in Gampaha | New Auto Air Condition',
  'Accurate R134a car AC gas refill & vacuum evacuation in Gampaha after pressure inspection.'
),
(
  'Car A/C Leak Detection & Repair',
  'car-ac-leak-repair',
  'Pinpoint leaking hoses, O-rings, seals, valves and coils before refilling gas.',
  'Systematic pressure leak detection across O-rings, crimped hoses, service valves, condensers, and evaporator cores.',
  'Inspection & Estimate',
  '/assets/images/vacuum-recharge.jpg',
  'Vehicle AC vacuum evacuation and refrigerant leak check at Gampaha workshop',
  './car-ac-leak-repair/',
  'Refrigerant leak detection',
  3, true, true,
  'Car AC Leak Repair & Detection Gampaha | New Auto Air Condition',
  'Pinpoint car AC refrigerant leaks in hoses, O-rings, condensers and coils in Gampaha before recharging gas.'
),
(
  'Car A/C Compressor Repair',
  'car-ac-compressor-repair',
  'Diagnostics, clutch checks, servicing and OEM-grade compressor replacement.',
  'Compressor clutch, bearing, control valve diagnostics, rebuilding, and genuine Denso / OEM-grade replacement.',
  'Inspection & Estimate',
  '/assets/images/denso-compressor.jpg',
  'Denso automotive AC compressor unit on workshop bench',
  './car-ac-compressor-repair/',
  'Compressor & component repair',
  4, true, true,
  'Car AC Compressor Repair Gampaha | New Auto Air Condition',
  'Automotive AC compressor diagnostics, clutch checks, servicing and replacement in Gampaha.'
),
(
  'Car A/C Evaporator Replacement',
  'car-ac-evaporator-replacement',
  'Careful dashboard access and cooling coil replacement for leaking or musty evaporators.',
  'Careful dashboard removal, cooling core and expansion valve replacement, and post-assembly leak and airflow testing.',
  'Inspection & Estimate',
  '/assets/images/evaporator-core.jpg',
  'Aluminum car AC evaporator core and expansion valve assembly',
  './car-ac-evaporator-replacement/',
  'Evaporator replacement',
  5, true, true,
  'Car AC Evaporator Replacement Gampaha | New Auto Air Condition',
  'Careful dashboard access and car AC evaporator cooling coil replacement in Gampaha.'
)
on conflict (slug) do nothing;

-- 5. Gallery Images (12 existing workshop photos)
insert into public.gallery_images (title, description, alt_text, category, placement, image_url, width, height, display_order, is_published)
select * from (values
  ('Walawwatta Workshop Bay', 'Sedans, kei vans, and Toyota HiAce vans inside our Gampaha workshop.', 'Vehicles parked inside New Auto Air Condition workshop bay in Walawwatta, Gampaha', 'vehicles', 'gallery', '/assets/images/hero-bay.jpg', 1400, 1201, 1, true),
  ('Manifold Pressure Testing', 'Dual manifold gauge testing and R134a gas charging on a Toyota Premio.', 'Toyota Premio connected to dual AC manifold gauges at New Auto Air Condition Gampaha', 'refill', 'gallery', '/assets/images/hero-gauges.jpg', 880, 1100, 2, true),
  ('R134a Refrigerant Charging', 'Controlled R134a refrigerant refilling with Genetron gas and pressure checks.', 'Car connected to AC pressure gauges and R134a refrigerant cylinder in Gampaha', 'refill', 'gallery', '/assets/images/gas-refill-r134a.jpg', 825, 1100, 3, true),
  ('Vacuum & Leak Check', 'Vacuum pump evacuation to clear moisture and air before recharging refrigerant.', 'Vehicle AC vacuum evacuation and refrigerant recharge in progress at Gampaha workshop', 'refill', 'gallery', '/assets/images/vacuum-recharge.jpg', 880, 1100, 4, true),
  ('Mitsubishi Canter A/C Check', 'High and low pressure A/C diagnostics on a Mitsubishi Canter commercial truck.', 'Mitsubishi Canter commercial truck connected to AC manifold gauges', 'refill', 'gallery', '/assets/images/commercial-canter.jpg', 825, 1100, 5, true),
  ('Dashboard Evaporator Care', 'Careful interior dashboard access for evaporator inspection and replacement.', 'Technician working carefully inside dashboard for car AC evaporator service', 'repairs', 'gallery', '/assets/images/about-dashboard.jpg', 619, 1100, 6, true),
  ('Evaporator & Valve Assembly', 'Aluminum evaporator cooling core and expansion valve inspected before installation.', 'Aluminum car AC evaporator core and expansion valve assembly', 'repairs', 'gallery', '/assets/images/evaporator-core.jpg', 777, 1100, 7, true),
  ('Compressor Servicing', 'Genuine Denso automotive A/C compressor inspected for quiet operation and pressure.', 'Denso automotive AC compressor unit on workshop bench', 'repairs', 'gallery', '/assets/images/denso-compressor.jpg', 619, 1100, 8, true),
  ('Pickup & 4x4 A/C Service', 'Under-hood A/C gauge diagnostics and cooling service on a Toyota Hilux.', 'Toyota Hilux pickup truck undergoing AC gauge inspection in Gampaha', 'repairs', 'gallery', '/assets/images/hilux-service.jpg', 619, 1100, 9, true),
  ('SUV & Sedan Service Bay', 'Range Rover Velar and BMW sedan serviced inside our Walawwatta bay.', 'SUVs and sedans inside New Auto Air Condition service bay in Gampaha', 'vehicles', 'gallery', '/assets/images/suv-sedan-bay.jpg', 879, 1100, 10, true),
  ('Dual-A/C SUV Care', 'Dual-A/C SUV inspection and cooling restoration at New Auto Air Condition.', 'Black Toyota Land Cruiser Prado inside Gampaha auto AC workshop', 'vehicles', 'gallery', '/assets/images/prado-gr.jpg', 690, 1100, 11, true),
  ('Hybrids & Family 4x4s', 'Honda Fit hybrid and Mitsubishi Pajero inside the workshop for A/C servicing.', 'Honda Fit hybrid and Mitsubishi Pajero in Gampaha auto AC workshop', 'vehicles', 'gallery', '/assets/images/fit-pajero-bay.jpg', 619, 1100, 12, true)
) as v(title, description, alt_text, category, placement, image_url, width, height, display_order, is_published)
where not exists (select 1 from public.gallery_images limit 1);
