CREATE TABLE job_queue (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
  status VARCHAR(50) DEFAULT 'pending', -- pending, picked, processing, done, failed
  retry_count INT DEFAULT 0,
  picked_at TIMESTAMP WITH TIME ZONE,
  next_retry_at TIMESTAMP WITH TIME ZONE,
  error_message TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now())
);

CREATE TABLE processing_logs (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
  page_number INT,
  status VARCHAR(50) DEFAULT 'pending', -- pending, done, failed
  replicate_prediction_id VARCHAR(255),
  output_image_url TEXT,
  error_message TEXT,
  processed_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now())
);

-- Jalankan di Supabase SQL Editor
INSERT INTO storage.buckets (id, name, public)
VALUES ('books', 'books', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Public Access books"
ON storage.objects FOR SELECT
USING ( bucket_id = 'books' );

CREATE POLICY "Service role can upload books"
ON storage.objects FOR INSERT
WITH CHECK ( bucket_id = 'books' );
