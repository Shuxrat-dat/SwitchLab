UPDATE categories
SET image_url = CASE slug
    WHEN 'keyboards' THEN '/art/keyboards.svg'
    WHEN 'switches' THEN '/art/switches.svg'
    WHEN 'keycaps' THEN '/art/keycaps.svg'
    ELSE image_url
END
WHERE slug IN ('keyboards', 'switches', 'keycaps');

UPDATE products
SET
    image_url = CASE category_id
        WHEN '10000000-0000-4000-8000-000000000001'::UUID THEN '/art/keyboards.svg'
        WHEN '10000000-0000-4000-8000-000000000002'::UUID THEN '/art/switches.svg'
        WHEN '10000000-0000-4000-8000-000000000003'::UUID THEN '/art/keycaps.svg'
        ELSE image_url
    END,
    gallery = jsonb_build_array(
        CASE category_id
            WHEN '10000000-0000-4000-8000-000000000001'::UUID THEN '/art/keyboards.svg'
            WHEN '10000000-0000-4000-8000-000000000002'::UUID THEN '/art/switches.svg'
            WHEN '10000000-0000-4000-8000-000000000003'::UUID THEN '/art/keycaps.svg'
            ELSE image_url
        END
    )
WHERE category_id IN (
    '10000000-0000-4000-8000-000000000001'::UUID,
    '10000000-0000-4000-8000-000000000002'::UUID,
    '10000000-0000-4000-8000-000000000003'::UUID
);
