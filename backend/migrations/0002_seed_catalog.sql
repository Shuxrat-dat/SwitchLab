INSERT INTO categories (id, name, slug, description, image_url)
VALUES
    (
        '10000000-0000-4000-8000-000000000001',
        'Mechanical Keyboards',
        'keyboards',
        'Complete enthusiast keyboards, tuned and ready for the desk.',
        'https://images.unsplash.com/photo-1587829741301-dc798b83add3'
    ),
    (
        '10000000-0000-4000-8000-000000000002',
        'Switches',
        'switches',
        'Linear, tactile, and clicky switches for every typing style.',
        'https://images.unsplash.com/photo-1595225476474-87563907a212'
    ),
    (
        '10000000-0000-4000-8000-000000000003',
        'Keycaps',
        'keycaps',
        'Durable keycap sets with crisp legends and distinctive profiles.',
        'https://images.unsplash.com/photo-1618384887929-16ec33fab9ef'
    )
ON CONFLICT (id) DO NOTHING;

INSERT INTO products (
    id,
    category_id,
    name,
    slug,
    description,
    price_cents,
    featured,
    image_url,
    gallery,
    specs
)
VALUES
    (
        '20000000-0000-4000-8000-000000000001',
        '10000000-0000-4000-8000-000000000001',
        'Switchyard 75',
        'switchyard-75',
        'A gasket-mounted 75% board with a CNC aluminum case, flex-cut FR4 plate, and a finely tuned acoustic profile.',
        18900,
        true,
        'https://images.unsplash.com/photo-1595225476474-87563907a212',
        '["https://images.unsplash.com/photo-1595225476474-87563907a212","https://images.unsplash.com/photo-1587829741301-dc798b83add3"]'::jsonb,
        '{"layout":"75%","mount":"gasket","case":"CNC aluminum","connectivity":"USB-C","firmware":"VIA/QMK","hot_swappable":true}'::jsonb
    ),
    (
        '20000000-0000-4000-8000-000000000002',
        '10000000-0000-4000-8000-000000000001',
        'Signal TKL',
        'signal-tkl',
        'A workhorse tenkeyless keyboard with a brass weight, isolated gasket mounting, and per-key RGB.',
        15900,
        true,
        'https://images.unsplash.com/photo-1587829741301-dc798b83add3',
        '["https://images.unsplash.com/photo-1587829741301-dc798b83add3"]'::jsonb,
        '{"layout":"TKL","mount":"isolated gasket","case":"anodized aluminum","connectivity":"USB-C","firmware":"VIA/QMK","hot_swappable":true}'::jsonb
    ),
    (
        '20000000-0000-4000-8000-000000000003',
        '10000000-0000-4000-8000-000000000001',
        'Junction 65',
        'junction-65',
        'A compact 65% keyboard with a soft polycarbonate plate and a clean blocker layout.',
        13900,
        false,
        'https://images.unsplash.com/photo-1618384887929-16ec33fab9ef',
        '["https://images.unsplash.com/photo-1618384887929-16ec33fab9ef"]'::jsonb,
        '{"layout":"65%","mount":"gasket","case":"aluminum","connectivity":"USB-C","firmware":"VIA/QMK","hot_swappable":true}'::jsonb
    ),
    (
        '20000000-0000-4000-8000-000000000004',
        '10000000-0000-4000-8000-000000000001',
        'Freight 96',
        'freight-96',
        'A space-efficient 96% keyboard that keeps a full number pad without the footprint of a traditional full-size board.',
        17900,
        false,
        'https://images.unsplash.com/photo-1615869442320-fd02a129c77c',
        '["https://images.unsplash.com/photo-1615869442320-fd02a129c77c"]'::jsonb,
        '{"layout":"96%","mount":"top mount","case":"aluminum","connectivity":"USB-C","firmware":"VIA/QMK","hot_swappable":true}'::jsonb
    ),
    (
        '20000000-0000-4000-8000-000000000005',
        '10000000-0000-4000-8000-000000000001',
        'Yardmaster Alice',
        'yardmaster-alice',
        'An ergonomic Alice-layout keyboard with a split typing angle, dual space bars, and a deep, controlled sound.',
        20900,
        true,
        'https://images.unsplash.com/photo-1595044426077-d36d9236d54a',
        '["https://images.unsplash.com/photo-1595044426077-d36d9236d54a"]'::jsonb,
        '{"layout":"Alice","mount":"gasket","case":"CNC aluminum","connectivity":"USB-C","firmware":"VIA/QMK","hot_swappable":true}'::jsonb
    ),
    (
        '20000000-0000-4000-8000-000000000006',
        '10000000-0000-4000-8000-000000000002',
        'Gateron Oil King',
        'gateron-oil-king',
        'A factory-lubed heavyweight linear switch with a nylon housing and smooth 55g actuation.',
        4500,
        true,
        'https://images.unsplash.com/photo-1625130694338-4110ba634e59',
        '["https://images.unsplash.com/photo-1625130694338-4110ba634e59"]'::jsonb,
        '{"type":"linear","actuation_force":"55g","bottom_out_force":"80g","travel":"4.0mm","factory_lubed":true}'::jsonb
    ),
    (
        '20000000-0000-4000-8000-000000000007',
        '10000000-0000-4000-8000-000000000002',
        'Kailh Box White',
        'kailh-box-white',
        'A crisp click-bar switch with IP56 dust resistance and a light, fast key feel.',
        3500,
        false,
        'https://images.unsplash.com/photo-1625130694338-4110ba634e59',
        '["https://images.unsplash.com/photo-1625130694338-4110ba634e59"]'::jsonb,
        '{"type":"clicky","actuation_force":"45g","bottom_out_force":"55g","travel":"3.6mm","dust_resistant":true}'::jsonb
    ),
    (
        '20000000-0000-4000-8000-000000000008',
        '10000000-0000-4000-8000-000000000003',
        'PBT Terminal Keycaps',
        'pbt-terminal-keycaps',
        'A 146-key Cherry-profile set in industrial green with dye-sublimated legends and broad layout support.',
        7900,
        true,
        'https://images.unsplash.com/photo-1618384887929-16ec33fab9ef',
        '["https://images.unsplash.com/photo-1618384887929-16ec33fab9ef","https://images.unsplash.com/photo-1595225476474-87563907a212"]'::jsonb,
        '{"material":"PBT","profile":"Cherry","legend":"dye-sublimated","key_count":146,"compatibility":"MX-style stems"}'::jsonb
    )
ON CONFLICT (id) DO NOTHING;

INSERT INTO product_variants (
    id,
    product_id,
    name,
    sku,
    price_cents,
    stock,
    attributes
)
VALUES
    ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'Railway Navy', 'SY75-NAVY', 18900, 18, '{"color":"Railway Navy","plate":"FR4"}'::jsonb),
    ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', 'Signal Silver', 'SY75-SILVER', 19400, 12, '{"color":"Signal Silver","plate":"polycarbonate"}'::jsonb),
    ('30000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000002', 'Graphite', 'SIGTKL-GRAPHITE', 15900, 16, '{"color":"Graphite","plate":"aluminum"}'::jsonb),
    ('30000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000002', 'E-White', 'SIGTKL-WHITE', 16900, 9, '{"color":"E-White","plate":"polycarbonate"}'::jsonb),
    ('30000000-0000-4000-8000-000000000005', '20000000-0000-4000-8000-000000000003', 'Crossing Red', 'J65-RED', 13900, 21, '{"color":"Crossing Red","plate":"polycarbonate"}'::jsonb),
    ('30000000-0000-4000-8000-000000000006', '20000000-0000-4000-8000-000000000003', 'Freight Grey', 'J65-GREY', 13900, 24, '{"color":"Freight Grey","plate":"FR4"}'::jsonb),
    ('30000000-0000-4000-8000-000000000007', '20000000-0000-4000-8000-000000000004', 'Midnight', 'F96-MIDNIGHT', 17900, 11, '{"color":"Midnight","plate":"aluminum"}'::jsonb),
    ('30000000-0000-4000-8000-000000000008', '20000000-0000-4000-8000-000000000004', 'Depot Cream', 'F96-CREAM', 18400, 8, '{"color":"Depot Cream","plate":"brass"}'::jsonb),
    ('30000000-0000-4000-8000-000000000009', '20000000-0000-4000-8000-000000000005', 'Marshalling Green', 'YMA-GREEN', 20900, 7, '{"color":"Marshalling Green","plate":"FR4"}'::jsonb),
    ('30000000-0000-4000-8000-000000000010', '20000000-0000-4000-8000-000000000005', 'Caboose Red', 'YMA-RED', 21400, 6, '{"color":"Caboose Red","plate":"polycarbonate"}'::jsonb),
    ('30000000-0000-4000-8000-000000000011', '20000000-0000-4000-8000-000000000006', '70 switches', 'OILKING-70', 4500, 40, '{"count":70}'::jsonb),
    ('30000000-0000-4000-8000-000000000012', '20000000-0000-4000-8000-000000000006', '110 switches', 'OILKING-110', 6800, 26, '{"count":110}'::jsonb),
    ('30000000-0000-4000-8000-000000000013', '20000000-0000-4000-8000-000000000007', '70 switches', 'BOXWHITE-70', 3500, 52, '{"count":70}'::jsonb),
    ('30000000-0000-4000-8000-000000000014', '20000000-0000-4000-8000-000000000007', '110 switches', 'BOXWHITE-110', 5400, 34, '{"count":110}'::jsonb),
    ('30000000-0000-4000-8000-000000000015', '20000000-0000-4000-8000-000000000008', 'Base kit', 'TERMINAL-BASE', 7900, 31, '{"kit":"Base","keys":146}'::jsonb),
    ('30000000-0000-4000-8000-000000000016', '20000000-0000-4000-8000-000000000008', 'Base + accents', 'TERMINAL-ACCENT', 9400, 19, '{"kit":"Base + accents","keys":164}'::jsonb)
ON CONFLICT (id) DO NOTHING;
