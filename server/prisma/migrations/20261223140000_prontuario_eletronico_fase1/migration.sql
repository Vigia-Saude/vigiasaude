-- Prontuário Eletrônico Único do Paciente — Fase 1 (Ambulatorial + Sigilo 3 Camadas)

-- 1. Expansão aditiva do enum Perfil (categorias clínicas)
ALTER TYPE "Perfil" ADD VALUE IF NOT EXISTS 'ENFERMEIRO';
ALTER TYPE "Perfil" ADD VALUE IF NOT EXISTS 'TEC_ENFERMAGEM';
ALTER TYPE "Perfil" ADD VALUE IF NOT EXISTS 'DENTISTA';
ALTER TYPE "Perfil" ADD VALUE IF NOT EXISTS 'PSICOLOGO';
ALTER TYPE "Perfil" ADD VALUE IF NOT EXISTS 'ASSISTENTE_SOCIAL';
ALTER TYPE "Perfil" ADD VALUE IF NOT EXISTS 'FARMACEUTICO';
ALTER TYPE "Perfil" ADD VALUE IF NOT EXISTS 'FISIOTERAPEUTA';

-- 2. Novos enums do módulo clínico
CREATE TYPE "StatusAtendimentoClinico" AS ENUM (
  'AGUARDANDO_TRIAGEM',
  'EM_TRIAGEM',
  'AGUARDANDO_ATENDIMENTO',
  'EM_ATENDIMENTO',
  'FINALIZADO',
  'CANCELADO'
);

CREATE TYPE "ClassificacaoRisco" AS ENUM (
  'NAO_URGENTE',
  'POUCO_URGENTE',
  'URGENTE',
  'MUITO_URGENTE',
  'EMERGENCIA'
);

CREATE TYPE "NivelSigiloProntuario" AS ENUM (
  'ADMINISTRATIVO',
  'CLINICO_GERAL',
  'RESTRITO_CATEGORIA'
);

CREATE TYPE "CategoriaClinica" AS ENUM (
  'MEDICO',
  'ENFERMAGEM',
  'ODONTOLOGIA',
  'PSICOLOGIA',
  'SERVICO_SOCIAL',
  'FARMACIA',
  'FISIOTERAPIA',
  'ADMINISTRATIVO'
);

CREATE TYPE "ContextoSigiloClinico" AS ENUM (
  'AMBULATORIAL_GERAL',
  'SAUDE_MENTAL',
  'UTI_INTERNACAO',
  'SIGILO_MANUAL'
);

CREATE TYPE "TipoEntradaAtendimento" AS ENUM (
  'FILA_RECEPCAO',
  'ATENDIMENTO_DIRETO'
);

CREATE TYPE "TipoAtestadoClinico" AS ENUM (
  'ATESTADO_MEDICO',
  'DECLARACAO_COMPARECIMENTO'
);

-- 3. Identificação profissional opcional em usuarios
ALTER TABLE "usuarios"
  ADD COLUMN IF NOT EXISTS "conselho_tipo" TEXT,
  ADD COLUMN IF NOT EXISTS "conselho_numero" TEXT,
  ADD COLUMN IF NOT EXISTS "conselho_uf" TEXT,
  ADD COLUMN IF NOT EXISTS "cbo" TEXT;

-- 4. Tabela principal de atendimentos clínicos
CREATE TABLE "atendimentos_clinicos" (
  "id" TEXT NOT NULL,
  "paciente_id" TEXT NOT NULL,
  "unidade_id" TEXT NOT NULL,
  "aberto_por_id" TEXT NOT NULL,
  "profissional_id" TEXT,
  "categoria_autor" "CategoriaClinica" NOT NULL DEFAULT 'ADMINISTRATIVO',
  "status" "StatusAtendimentoClinico" NOT NULL DEFAULT 'AGUARDANDO_TRIAGEM',
  "tipo_entrada" "TipoEntradaAtendimento" NOT NULL DEFAULT 'FILA_RECEPCAO',
  "nivel_sigilo" "NivelSigiloProntuario" NOT NULL DEFAULT 'CLINICO_GERAL',
  "contexto_sigilo" "ContextoSigiloClinico" NOT NULL DEFAULT 'AMBULATORIAL_GERAL',
  "motivo_visita" TEXT,
  "subjetivo" TEXT,
  "objetivo" TEXT,
  "avaliacao" TEXT,
  "plano" TEXT,
  "evolucao_livre" TEXT,
  "cid10_codigo" TEXT,
  "cid10_descricao" TEXT,
  "ciap2_codigo" TEXT,
  "ciap2_descricao" TEXT,
  "conduta_desfecho" TEXT,
  "aberto_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "iniciado_em" TIMESTAMPTZ(6),
  "finalizado_em" TIMESTAMPTZ(6),
  "cancelado_em" TIMESTAMPTZ(6),
  "motivo_cancelamento" TEXT,
  "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "atendimentos_clinicos_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "atendimentos_clinicos_paciente_id_fkey" FOREIGN KEY ("paciente_id") REFERENCES "pacientes"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "atendimentos_clinicos_unidade_id_fkey" FOREIGN KEY ("unidade_id") REFERENCES "unidades"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "atendimentos_clinicos_aberto_por_id_fkey" FOREIGN KEY ("aberto_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "atendimentos_clinicos_profissional_id_fkey" FOREIGN KEY ("profissional_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "atendimentos_clinicos_paciente_id_aberto_em_idx" ON "atendimentos_clinicos"("paciente_id", "aberto_em" DESC);
CREATE INDEX "atendimentos_clinicos_unidade_id_status_aberto_em_idx" ON "atendimentos_clinicos"("unidade_id", "status", "aberto_em");
CREATE INDEX "atendimentos_clinicos_profissional_id_idx" ON "atendimentos_clinicos"("profissional_id");

-- 5. Triagem e sinais vitais (1:1 por atendimento)
CREATE TABLE "triagens_sinais_vitais" (
  "id" TEXT NOT NULL,
  "atendimento_id" TEXT NOT NULL,
  "profissional_id" TEXT NOT NULL,
  "pressao_sistolica" INTEGER,
  "pressao_diastolica" INTEGER,
  "freq_cardiaca" INTEGER,
  "freq_respiratoria" INTEGER,
  "temperatura" DECIMAL(4,1),
  "saturacao_o2" INTEGER,
  "glicemia_capilar" INTEGER,
  "peso_kg" DECIMAL(5,2),
  "altura_cm" DECIMAL(5,1),
  "queixa_principal" TEXT NOT NULL,
  "classificacao_risco" "ClassificacaoRisco" NOT NULL DEFAULT 'POUCO_URGENTE',
  "alergias_informadas" TEXT,
  "observacao" TEXT,
  "registrado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "triagens_sinais_vitais_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "triagens_sinais_vitais_atendimento_id_key" UNIQUE ("atendimento_id"),
  CONSTRAINT "triagens_sinais_vitais_atendimento_id_fkey" FOREIGN KEY ("atendimento_id") REFERENCES "atendimentos_clinicos"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "triagens_sinais_vitais_profissional_id_fkey" FOREIGN KEY ("profissional_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "triagens_sinais_vitais_profissional_id_idx" ON "triagens_sinais_vitais"("profissional_id");

-- 6. Itens de prescrição
CREATE TABLE "prescricao_itens" (
  "id" TEXT NOT NULL,
  "atendimento_id" TEXT NOT NULL,
  "catmat_codigo" TEXT,
  "medicamento_nome" TEXT NOT NULL,
  "concentracao" TEXT,
  "forma_farmaceutica" TEXT,
  "posologia" TEXT NOT NULL,
  "via_administracao" TEXT,
  "duracao_dias" INTEGER,
  "quantidade" TEXT,
  "uso_continuo" BOOLEAN NOT NULL DEFAULT false,
  "observacao" TEXT,
  "disponivel_rede_momento" BOOLEAN,
  "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "prescricao_itens_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "prescricao_itens_atendimento_id_fkey" FOREIGN KEY ("atendimento_id") REFERENCES "atendimentos_clinicos"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "prescricao_itens_atendimento_id_idx" ON "prescricao_itens"("atendimento_id");

-- 7. Atestados e declarações de comparecimento
CREATE TABLE "atestados_clinicos" (
  "id" TEXT NOT NULL,
  "atendimento_id" TEXT NOT NULL,
  "tipo" "TipoAtestadoClinico" NOT NULL DEFAULT 'ATESTADO_MEDICO',
  "dias_afastamento" INTEGER,
  "data_inicio" DATE NOT NULL,
  "incluir_cid" BOOLEAN NOT NULL DEFAULT false,
  "cid10_codigo" TEXT,
  "texto" TEXT NOT NULL,
  "emitido_por_id" TEXT NOT NULL,
  "emitido_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "atestados_clinicos_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "atestados_clinicos_atendimento_id_fkey" FOREIGN KEY ("atendimento_id") REFERENCES "atendimentos_clinicos"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "atestados_clinicos_emitido_por_id_fkey" FOREIGN KEY ("emitido_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "atestados_clinicos_atendimento_id_idx" ON "atestados_clinicos"("atendimento_id");
CREATE INDEX "atestados_clinicos_emitido_por_id_idx" ON "atestados_clinicos"("emitido_por_id");

-- 8. Adendos / Retificações imutáveis
CREATE TABLE "prontuario_adendos" (
  "id" TEXT NOT NULL,
  "atendimento_id" TEXT NOT NULL,
  "autor_id" TEXT NOT NULL,
  "categoria_autor" "CategoriaClinica" NOT NULL,
  "texto" TEXT NOT NULL,
  "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "prontuario_adendos_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "prontuario_adendos_atendimento_id_fkey" FOREIGN KEY ("atendimento_id") REFERENCES "atendimentos_clinicos"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "prontuario_adendos_autor_id_fkey" FOREIGN KEY ("autor_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "prontuario_adendos_atendimento_id_idx" ON "prontuario_adendos"("atendimento_id");
CREATE INDEX "prontuario_adendos_autor_id_idx" ON "prontuario_adendos"("autor_id");

-- 9. Anexos clínicos com controle de sigilo
CREATE TABLE "prontuario_anexos" (
  "id" TEXT NOT NULL,
  "paciente_id" TEXT NOT NULL,
  "atendimento_id" TEXT,
  "enviado_por_id" TEXT NOT NULL,
  "categoria_autor" "CategoriaClinica" NOT NULL,
  "nivel_sigilo" "NivelSigiloProntuario" NOT NULL DEFAULT 'CLINICO_GERAL',
  "nome_original" TEXT NOT NULL,
  "mime_type" TEXT NOT NULL,
  "tamanho_bytes" INTEGER NOT NULL,
  "storage_key" TEXT NOT NULL,
  "descricao" TEXT,
  "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "prontuario_anexos_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "prontuario_anexos_storage_key_key" UNIQUE ("storage_key"),
  CONSTRAINT "prontuario_anexos_paciente_id_fkey" FOREIGN KEY ("paciente_id") REFERENCES "pacientes"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "prontuario_anexos_atendimento_id_fkey" FOREIGN KEY ("atendimento_id") REFERENCES "atendimentos_clinicos"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "prontuario_anexos_enviado_por_id_fkey" FOREIGN KEY ("enviado_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "prontuario_anexos_paciente_id_idx" ON "prontuario_anexos"("paciente_id");
CREATE INDEX "prontuario_anexos_atendimento_id_idx" ON "prontuario_anexos"("atendimento_id");

-- 10. Acessos emergenciais justificados (break-the-glass LGPD)
CREATE TABLE "prontuario_acessos_emergenciais" (
  "id" TEXT NOT NULL,
  "paciente_id" TEXT NOT NULL,
  "atendimento_id" TEXT,
  "usuario_id" TEXT NOT NULL,
  "categoria_usuario" "CategoriaClinica" NOT NULL,
  "justificativa" TEXT NOT NULL,
  "concedido_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expira_em" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "prontuario_acessos_emergenciais_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "prontuario_acessos_emergenciais_paciente_id_fkey" FOREIGN KEY ("paciente_id") REFERENCES "pacientes"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "prontuario_acessos_emergenciais_atendimento_id_fkey" FOREIGN KEY ("atendimento_id") REFERENCES "atendimentos_clinicos"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "prontuario_acessos_emergenciais_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "prontuario_acessos_emergenciais_paciente_id_usuario_id_expi_idx" ON "prontuario_acessos_emergenciais"("paciente_id", "usuario_id", "expira_em");

-- 11. Vínculo opcional da fila de regulação com o atendimento clínico de origem
ALTER TABLE "fila_regulacao"
  ADD COLUMN IF NOT EXISTS "atendimento_clinico_id" TEXT;

ALTER TABLE "fila_regulacao"
  ADD CONSTRAINT "fila_regulacao_atendimento_clinico_id_fkey"
  FOREIGN KEY ("atendimento_clinico_id") REFERENCES "atendimentos_clinicos"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX IF NOT EXISTS "fila_regulacao_atendimento_clinico_id_idx" ON "fila_regulacao"("atendimento_clinico_id");
