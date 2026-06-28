-- Tabel orders
CREATE TABLE orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  theme_id TEXT,
  child_name TEXT,
  child_gender TEXT CHECK (child_gender IN ('male', 'female')),
  status TEXT CHECK (status IN (
    'draft', 'photos_uploaded', 'pending_payment', 'paid', 'queued',
    'processing', 'generating_pdf', 'completed', 'failed'
  )) DEFAULT 'draft',
  is_free BOOLEAN DEFAULT FALSE,
  payment_id TEXT,
  payment_method TEXT,
  amount_idr INT DEFAULT 0,
  pdf_url TEXT,
  pdf_watermark_url TEXT,
  retry_count INT DEFAULT 0,
  error_message TEXT,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Tabel order_photos
CREATE TABLE order_photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
  storage_path TEXT NOT NULL,
  public_url TEXT,
  file_name TEXT,
  file_size INT,
  is_primary BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- RLS
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_photos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own orders"
  ON orders FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own orders"
  ON orders FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own orders"
  ON orders FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can view own order photos"
  ON order_photos FOR SELECT
  USING (order_id IN (
    SELECT id FROM orders WHERE user_id = auth.uid()
  ));

CREATE POLICY "Service role full access orders"
  ON orders FOR ALL USING (true);

CREATE POLICY "Service role full access order_photos"
  ON order_photos FOR ALL USING (true);

/*
-- Jalankan di Supabase SQL Editor
INSERT INTO storage.buckets (id, name, public)
VALUES ('order-photos', 'order-photos', false);

CREATE POLICY "Service role can upload order photos"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'order-photos');

CREATE POLICY "Users can view own order photos"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'order-photos'
  AND auth.uid()::text = (storage.foldername(name))[1]
);
*/
