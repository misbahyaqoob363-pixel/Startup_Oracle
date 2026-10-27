-- SQL Migration for Supabase startup_knowledge_base
-- Run this in your Supabase SQL Editor: Dashboard -> SQL Editor -> New query

CREATE TABLE IF NOT EXISTS public.startup_knowledge_base (
    id TEXT PRIMARY KEY,
    name TEXT,
    category TEXT,
    category_code TEXT,
    city TEXT,
    state_code TEXT,
    founded_at TEXT,
    funding_total_usd NUMERIC,
    funding_rounds INTEGER,
    status TEXT,
    labels INTEGER,
    primary_reason TEXT,
    is_bootstrap INTEGER,
    rag_narrative TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index frequently queried columns for high-speed RAG and sector matching
CREATE INDEX IF NOT EXISTS idx_skb_category ON public.startup_knowledge_base(category_code);
CREATE INDEX IF NOT EXISTS idx_skb_city ON public.startup_knowledge_base(city);
CREATE INDEX IF NOT EXISTS idx_skb_status ON public.startup_knowledge_base(status);

-- Enable Row Level Security (RLS) and grant read access to authenticated and anon users
ALTER TABLE public.startup_knowledge_base ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public read access to startup_knowledge_base"
ON public.startup_knowledge_base
FOR SELECT
TO anon, authenticated
USING (true);

CREATE POLICY "Allow service role full access to startup_knowledge_base"
ON public.startup_knowledge_base
FOR ALL
TO service_role
USING (true);
