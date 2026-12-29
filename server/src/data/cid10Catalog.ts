export interface Cid10Item {
  codigo: string;
  descricao: string;
  grupo: string;
}

export const CID10_CATALOG: Cid10Item[] = [
  // Doenças Infecciosas e Parasitárias
  { codigo: 'A09', descricao: 'Diarreia e gastroenterite de origem infecciosa presumível', grupo: 'Infecciosas' },
  { codigo: 'A15', descricao: 'Tuberculose respiratória', grupo: 'Infecciosas' },
  { codigo: 'A30', descricao: 'Hanseníase', grupo: 'Infecciosas' },
  { codigo: 'A90', descricao: 'Dengue (dengue clássica)', grupo: 'Infecciosas' },
  { codigo: 'A92.0', descricao: 'Febre de Chikungunya', grupo: 'Infecciosas' },
  { codigo: 'A92.8', descricao: 'Doença pelo vírus Zika', grupo: 'Infecciosas' },
  { codigo: 'B01', descricao: 'Varicela (catapora)', grupo: 'Infecciosas' },
  { codigo: 'B02', descricao: 'Herpes zóster', grupo: 'Infecciosas' },
  { codigo: 'B34.2', descricao: 'Infecção por coronavírus', grupo: 'Infecciosas' },
  { codigo: 'B34.9', descricao: 'Infecção viral não especificada', grupo: 'Infecciosas' },
  { codigo: 'B35', descricao: 'Dermatofitose (micose superficial)', grupo: 'Infecciosas' },
  { codigo: 'B37', descricao: 'Candidíase', grupo: 'Infecciosas' },
  { codigo: 'B86', descricao: 'Escabiose (sarna)', grupo: 'Infecciosas' },

  // Endócrinas, Nutricionais e Metabólicas
  { codigo: 'D50', descricao: 'Anemia por deficiência de ferro', grupo: 'Hematológicas' },
  { codigo: 'E03', descricao: 'Hipotireoidismo', grupo: 'Endócrinas' },
  { codigo: 'E05', descricao: 'Tireotoxicose (hipertireoidismo)', grupo: 'Endócrinas' },
  { codigo: 'E10', descricao: 'Diabetes mellitus insulino-dependente (Tipo 1)', grupo: 'Endócrinas' },
  { codigo: 'E11', descricao: 'Diabetes mellitus não-insulino-dependente (Tipo 2)', grupo: 'Endócrinas' },
  { codigo: 'E14', descricao: 'Diabetes mellitus não especificado', grupo: 'Endócrinas' },
  { codigo: 'E55', descricao: 'Deficiência de vitamina D', grupo: 'Endócrinas' },
  { codigo: 'E66', descricao: 'Obesidade', grupo: 'Endócrinas' },
  { codigo: 'E78', descricao: 'Distúrbios do metabolismo de lipoproteínas (dislipidemia)', grupo: 'Endócrinas' },
  { codigo: 'E78.0', descricao: 'Hipercolesterolemia pura', grupo: 'Endócrinas' },
  { codigo: 'E86', descricao: 'Depleção de volume (desidratação)', grupo: 'Endócrinas' },

  // Transtornos Mentais e Comportamentais (Saúde Mental)
  { codigo: 'F10', descricao: 'Transtornos mentais e comportamentais devidos ao uso de álcool', grupo: 'Saúde Mental' },
  { codigo: 'F17', descricao: 'Transtornos devidos ao uso de fumo (tabagismo)', grupo: 'Saúde Mental' },
  { codigo: 'F19', descricao: 'Transtornos devidos ao uso de múltiplas drogas', grupo: 'Saúde Mental' },
  { codigo: 'F20', descricao: 'Esquizofrenia', grupo: 'Saúde Mental' },
  { codigo: 'F31', descricao: 'Transtorno afetivo bipolar', grupo: 'Saúde Mental' },
  { codigo: 'F32', descricao: 'Episódio depressivo', grupo: 'Saúde Mental' },
  { codigo: 'F32.1', descricao: 'Episódio depressivo moderado', grupo: 'Saúde Mental' },
  { codigo: 'F32.2', descricao: 'Episódio depressivo grave sem sintomas psicóticos', grupo: 'Saúde Mental' },
  { codigo: 'F33', descricao: 'Transtorno depressivo recorrente', grupo: 'Saúde Mental' },
  { codigo: 'F40', descricao: 'Transtornos fóbico-ansiosos', grupo: 'Saúde Mental' },
  { codigo: 'F41', descricao: 'Outros transtornos ansiosos', grupo: 'Saúde Mental' },
  { codigo: 'F41.0', descricao: 'Transtorno de pânico', grupo: 'Saúde Mental' },
  { codigo: 'F41.1', descricao: 'Ansiedade generalizada', grupo: 'Saúde Mental' },
  { codigo: 'F43', descricao: 'Reações ao stress grave e transtornos de adaptação', grupo: 'Saúde Mental' },
  { codigo: 'F51.0', descricao: 'Insônia não-orgânica', grupo: 'Saúde Mental' },
  { codigo: 'F84.0', descricao: 'Autismo infantil (TEA)', grupo: 'Saúde Mental' },
  { codigo: 'F90', descricao: 'Transtornos hipercinéticos (TDAH)', grupo: 'Saúde Mental' },

  // Sistema Nervoso, Olhos e Ouvidos
  { codigo: 'G40', descricao: 'Epilepsia', grupo: 'Neurológicas' },
  { codigo: 'G43', descricao: 'Enxaqueca', grupo: 'Neurológicas' },
  { codigo: 'G44', descricao: 'Outras síndromes de algias cefálicas (cefaleia)', grupo: 'Neurológicas' },
  { codigo: 'G47', descricao: 'Distúrbios do sono', grupo: 'Neurológicas' },
  { codigo: 'H10', descricao: 'Conjuntivite', grupo: 'Oftalmológicas' },
  { codigo: 'H60', descricao: 'Otite externa', grupo: 'Otorrino' },
  { codigo: 'H65', descricao: 'Otite média não-supurativa', grupo: 'Otorrino' },
  { codigo: 'H66', descricao: 'Otite média supurativa', grupo: 'Otorrino' },
  { codigo: 'H81', descricao: 'Transtornos da função vestibular (vertigem)', grupo: 'Otorrino' },

  // Aparelho Circulatório
  { codigo: 'I10', descricao: 'Hipertensão essencial (primária)', grupo: 'Cardiovasculares' },
  { codigo: 'I11', descricao: 'Doença cardíaca hipertensiva', grupo: 'Cardiovasculares' },
  { codigo: 'I20', descricao: 'Angina pectoris', grupo: 'Cardiovasculares' },
  { codigo: 'I25', descricao: 'Doença isquêmica crônica do coração', grupo: 'Cardiovasculares' },
  { codigo: 'I48', descricao: 'Flutter e fibrilação atrial', grupo: 'Cardiovasculares' },
  { codigo: 'I50', descricao: 'Insuficiência cardíaca', grupo: 'Cardiovasculares' },
  { codigo: 'I64', descricao: 'Acidente vascular cerebral não especificado (AVC)', grupo: 'Cardiovasculares' },
  { codigo: 'I83', descricao: 'Varizes dos membros inferiores', grupo: 'Cardiovasculares' },
  { codigo: 'I84', descricao: 'Hemorroidas', grupo: 'Cardiovasculares' },

  // Aparelho Respiratório
  { codigo: 'J00', descricao: 'Nasofaringite aguda (resfriado comum)', grupo: 'Respiratórias' },
  { codigo: 'J01', descricao: 'Sinusite aguda', grupo: 'Respiratórias' },
  { codigo: 'J02', descricao: 'Faringite aguda', grupo: 'Respiratórias' },
  { codigo: 'J03', descricao: 'Amigdalite aguda', grupo: 'Respiratórias' },
  { codigo: 'J04', descricao: 'Laringite e traqueíte agudas', grupo: 'Respiratórias' },
  { codigo: 'J06.9', descricao: 'Infecção aguda das vias aéreas superiores (IVAS)', grupo: 'Respiratórias' },
  { codigo: 'J11', descricao: 'Influenza (gripe) com vírus não identificado', grupo: 'Respiratórias' },
  { codigo: 'J18', descricao: 'Pneumonia por microrganismo não especificado', grupo: 'Respiratórias' },
  { codigo: 'J20', descricao: 'Bronquite aguda', grupo: 'Respiratórias' },
  { codigo: 'J30', descricao: 'Rinite alérgica e vasomotora', grupo: 'Respiratórias' },
  { codigo: 'J32', descricao: 'Sinusite crônica', grupo: 'Respiratórias' },
  { codigo: 'J44', descricao: 'Doença pulmonar obstrutiva crônica (DPOC)', grupo: 'Respiratórias' },
  { codigo: 'J45', descricao: 'Asma', grupo: 'Respiratórias' },

  // Odontologia e Aparelho Digestivo
  { codigo: 'K02', descricao: 'Cárie dentária', grupo: 'Odontologia' },
  { codigo: 'K04', descricao: 'Doenças da polpa e dos tecidos periapicais', grupo: 'Odontologia' },
  { codigo: 'K05', descricao: 'Gengivite e doenças periodontais', grupo: 'Odontologia' },
  { codigo: 'K21', descricao: 'Doença de refluxo gastroesofágico', grupo: 'Digestivas' },
  { codigo: 'K29', descricao: 'Gastrite e duodenite', grupo: 'Digestivas' },
  { codigo: 'K30', descricao: 'Dispepsia', grupo: 'Digestivas' },
  { codigo: 'K58', descricao: 'Síndrome do cólon irritável', grupo: 'Digestivas' },
  { codigo: 'K59.0', descricao: 'Constipação', grupo: 'Digestivas' },
  { codigo: 'K80', descricao: 'Colelitíase (cálculo na vesícula)', grupo: 'Digestivas' },

  // Pele e Tecido Subcutâneo
  { codigo: 'L02', descricao: 'Abscesso cutâneo, furúnculo e antraz', grupo: 'Dermatológicas' },
  { codigo: 'L03', descricao: 'Celulite', grupo: 'Dermatológicas' },
  { codigo: 'L20', descricao: 'Dermatite atópica', grupo: 'Dermatológicas' },
  { codigo: 'L23', descricao: 'Dermatite alérgica de contato', grupo: 'Dermatológicas' },
  { codigo: 'L30.9', descricao: 'Dermatite não especificada', grupo: 'Dermatológicas' },
  { codigo: 'L50', descricao: 'Urticária', grupo: 'Dermatológicas' },
  { codigo: 'L70', descricao: 'Acne', grupo: 'Dermatológicas' },
  { codigo: 'L89', descricao: 'Úlcera de decúbito (lesão por pressão)', grupo: 'Dermatológicas' },

  // Osteomusculares e Tecido Conjuntivo
  { codigo: 'M15', descricao: 'Poliartrose', grupo: 'Osteomusculares' },
  { codigo: 'M17', descricao: 'Gonartrose (artrose do joelho)', grupo: 'Osteomusculares' },
  { codigo: 'M19', descricao: 'Outras artroses', grupo: 'Osteomusculares' },
  { codigo: 'M25.5', descricao: 'Dor articular (artralgia)', grupo: 'Osteomusculares' },
  { codigo: 'M54.2', descricao: 'Cervicalgia', grupo: 'Osteomusculares' },
  { codigo: 'M54.4', descricao: 'Lumbago com ciática', grupo: 'Osteomusculares' },
  { codigo: 'M54.5', descricao: 'Dor lombar baixa (lombalgia)', grupo: 'Osteomusculares' },
  { codigo: 'M62.6', descricao: 'Distensão muscular', grupo: 'Osteomusculares' },
  { codigo: 'M75', descricao: 'Lesões do ombro', grupo: 'Osteomusculares' },
  { codigo: 'M77', descricao: 'Outras entesopatias (tendinites)', grupo: 'Osteomusculares' },
  { codigo: 'M79.1', descricao: 'Mialgia', grupo: 'Osteomusculares' },
  { codigo: 'M81', descricao: 'Osteoporose sem fratura patológica', grupo: 'Osteomusculares' },

  // Geniturinário e Saúde da Mulher
  { codigo: 'N10', descricao: 'Nefrite túbulo-intersticial aguda (pielonefrite)', grupo: 'Geniturinárias' },
  { codigo: 'N20', descricao: 'Calculose do rim e do ureter', grupo: 'Geniturinárias' },
  { codigo: 'N30', descricao: 'Cistite', grupo: 'Geniturinárias' },
  { codigo: 'N39.0', descricao: 'Infecção do trato urinário de localização não especificada', grupo: 'Geniturinárias' },
  { codigo: 'N40', descricao: 'Hiperplasia da próstata', grupo: 'Geniturinárias' },
  { codigo: 'N76', descricao: 'Outras afecções inflamatórias da vagina e da vulva', grupo: 'Saúde da Mulher' },
  { codigo: 'N92', descricao: 'Menstruação excessiva, frequente e irregular', grupo: 'Saúde da Mulher' },
  { codigo: 'N94', descricao: 'Dor e outras afecções associadas aos órgãos genitais femininos', grupo: 'Saúde da Mulher' },

  // Sintomas e Sinais Gerais
  { codigo: 'R05', descricao: 'Tosse', grupo: 'Sintomas Gerais' },
  { codigo: 'R06.0', descricao: 'Dispneia', grupo: 'Sintomas Gerais' },
  { codigo: 'R07.4', descricao: 'Dor torácica não especificada', grupo: 'Sintomas Gerais' },
  { codigo: 'R10', descricao: 'Dor abdominal e pélvica', grupo: 'Sintomas Gerais' },
  { codigo: 'R11', descricao: 'Náusea e vômitos', grupo: 'Sintomas Gerais' },
  { codigo: 'R42', descricao: 'Tontura e instabilidade', grupo: 'Sintomas Gerais' },
  { codigo: 'R50', descricao: 'Febre de origem desconhecida', grupo: 'Sintomas Gerais' },
  { codigo: 'R51', descricao: 'Cefaleia', grupo: 'Sintomas Gerais' },
  { codigo: 'R52', descricao: 'Dor não classificada em outra parte', grupo: 'Sintomas Gerais' },
  { codigo: 'R53', descricao: 'Mal estar e fadiga', grupo: 'Sintomas Gerais' },
  { codigo: 'R73', descricao: 'Elevação da glicemia', grupo: 'Sintomas Gerais' },

  // Lesões e Fatores que Influenciam o Estado de Saúde (APS / Pré-natal / Puericultura)
  { codigo: 'S93.4', descricao: 'Entorse e distensão do tornozelo', grupo: 'Trauma' },
  { codigo: 'T14.0', descricao: 'Traumatismo superficial de região não especificada', grupo: 'Trauma' },
  { codigo: 'Z00.0', descricao: 'Exame médico geral (rotina/check-up)', grupo: 'APS/Rotina' },
  { codigo: 'Z00.1', descricao: 'Exame de rotina de saúde da criança (puericultura)', grupo: 'APS/Rotina' },
  { codigo: 'Z01.4', descricao: 'Exame ginecológico (preventivo)', grupo: 'Saúde da Mulher' },
  { codigo: 'Z30', descricao: 'Anticoncepção (planejamento familiar)', grupo: 'Saúde da Mulher' },
  { codigo: 'Z34', descricao: 'Supervisão de gravidez normal (pré-natal)', grupo: 'Saúde da Mulher' },
  { codigo: 'Z71.9', descricao: 'Aconselhamento não especificado', grupo: 'APS/Rotina' },
  { codigo: 'Z76.0', descricao: 'Emissão de prescrição de repetição (renovação de receita)', grupo: 'APS/Rotina' },
];

function normalize(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function buscarCid10(termo?: string, limit = 20): Cid10Item[] {
  const q = normalize(termo || '');
  if (!q) {
    return CID10_CATALOG.slice(0, limit);
  }
  return CID10_CATALOG.filter(
    (item) =>
      normalize(item.codigo).includes(q) ||
      normalize(item.descricao).includes(q) ||
      normalize(item.grupo).includes(q)
  ).slice(0, limit);
}
