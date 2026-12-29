-- Hardening clínico e LGPD do Prontuário Eletrônico Único (Fase 1.1)

ALTER TABLE "pacientes"
  ADD COLUMN IF NOT EXISTS "alergias_negadas" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "condicoes_cronicas" TEXT,
  ADD COLUMN IF NOT EXISTS "medicamentos_uso_continuo" TEXT,
  ADD COLUMN IF NOT EXISTS "gestante" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "dum" DATE;

ALTER TABLE "triagens_sinais_vitais"
  ADD COLUMN IF NOT EXISTS "escala_dor" INTEGER,
  ADD COLUMN IF NOT EXISTS "glicemia_condicao" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'triagens_sinais_vitais_escala_dor_check'
  ) THEN
    ALTER TABLE "triagens_sinais_vitais"
      ADD CONSTRAINT "triagens_sinais_vitais_escala_dor_check"
      CHECK ("escala_dor" IS NULL OR ("escala_dor" >= 0 AND "escala_dor" <= 10));
  END IF;
END $$;

ALTER TABLE "atendimentos_clinicos"
  ADD COLUMN IF NOT EXISTS "hash_integridade" TEXT;

ALTER TABLE "prescricao_itens"
  ADD COLUMN IF NOT EXISTS "alerta_alergia_confirmado" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "justificativa_alergia" TEXT;

ALTER TABLE "prontuario_acessos_emergenciais"
  ADD COLUMN IF NOT EXISTS "ip_origem" TEXT,
  ADD COLUMN IF NOT EXISTS "user_agent" TEXT,
  ADD COLUMN IF NOT EXISTS "unidade_id" TEXT;
