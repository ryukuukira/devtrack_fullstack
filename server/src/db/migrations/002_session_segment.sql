-- Migração 002: separa o início do segmento atual do início original da sessão.
-- Isso evita que o tempo pausado seja contabilizado ao retomar.

ALTER TABLE study_sessions ADD COLUMN segment_started_at TEXT;

UPDATE study_sessions
SET segment_started_at = started_at
WHERE is_active = 1 AND segment_started_at IS NULL;
