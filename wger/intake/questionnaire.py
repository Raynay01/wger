# This file is part of wger Workout Manager.
#
# wger Workout Manager is free software: you can redistribute it and/or modify
# it under the terms of the GNU Affero General Public License as published by
# the Free Software Foundation, either version 3 of the License, or
# (at your option) any later version.
#
# wger Workout Manager is distributed in the hope that it will be useful,
# but WITHOUT ANY WARRANTY; without even the implied warranty of
# MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
# GNU General Public License for more details.
#
# You should have received a copy of the GNU Affero General Public License
# along with Workout Manager.  If not, see <http://www.gnu.org/licenses/>.

"""
The intake questionnaire of ALMOVA: one form for the services the person
chooses, where a question shared by several services is asked once.

The texts are clinical content in Brazilian Portuguese, like the TACO food
names, not interface strings: the web app renders them as they come. The same
definition validates the answers, finds the warning signs and writes the
report for the team.
"""

# Standard Library
import datetime
import re
from dataclasses import (
    dataclass,
    field,
)


NUTRITION = 'nutrition'
TRAINING = 'training'
PHYSIO = 'physio'
SERVICES = (NUTRITION, TRAINING, PHYSIO)
SERVICE_LABELS = {
    NUTRITION: 'Nutrição',
    TRAINING: 'Treinamento físico',
    PHYSIO: 'Fisioterapia e reabilitação',
}
ALL = frozenset(SERVICES)

NONE = 'nenhum'
"""Option meaning "none of these", exclusive in multiple choice"""

MAX_TEXT = 2000

# Text questions holding a phone number: Brazilian, with area code (country code optional)
PHONE_QUESTIONS = {'whatsapp'}

# Regions of the body map, front and back view
BODY_REGIONS = {
    'cabeca': 'Cabeça',
    'pescoco': 'Pescoço',
    'ombro_e': 'Ombro esquerdo',
    'ombro_d': 'Ombro direito',
    'peito': 'Peito',
    'abdome': 'Abdome',
    'braco_e': 'Braço esquerdo',
    'braco_d': 'Braço direito',
    'cotovelo_e': 'Cotovelo esquerdo',
    'cotovelo_d': 'Cotovelo direito',
    'punho_mao_e': 'Punho e mão esquerdos',
    'punho_mao_d': 'Punho e mão direitos',
    'quadril_e': 'Quadril esquerdo',
    'quadril_d': 'Quadril direito',
    'coxa_e': 'Coxa esquerda',
    'coxa_d': 'Coxa direita',
    'joelho_e': 'Joelho esquerdo',
    'joelho_d': 'Joelho direito',
    'perna_e': 'Perna esquerda',
    'perna_d': 'Perna direita',
    'tornozelo_pe_e': 'Tornozelo e pé esquerdos',
    'tornozelo_pe_d': 'Tornozelo e pé direitos',
    'cervical': 'Nuca e coluna cervical',
    'toracica': 'Meio das costas (coluna torácica)',
    'lombar': 'Lombar (parte baixa das costas)',
    'gluteo_e': 'Glúteo esquerdo',
    'gluteo_d': 'Glúteo direito',
    'posterior_coxa_e': 'Parte de trás da coxa esquerda',
    'posterior_coxa_d': 'Parte de trás da coxa direita',
    'panturrilha_e': 'Panturrilha esquerda',
    'panturrilha_d': 'Panturrilha direita',
}


@dataclass(frozen=True)
class Question:
    id: str
    label: str
    kind: str
    """single, multi, text, longtext, number, scale, yesno, date, body, grid, consent"""
    options: tuple = ()
    required: bool = False
    show_if: tuple = ()
    """(question id, value or tuple of values): shown when that answer matches"""
    hint: str = ''
    unit: str = ''
    minimum: float | None = None
    maximum: float | None = None
    rows: tuple = ()
    """grid: (row id, label) pairs, each answered with one of the options"""
    services: frozenset = ALL
    profile: str = ''
    """Kept in the user's profile, not in the answers (no duplicated personal data)"""

    def visible(self, answers: dict) -> bool:
        if not self.show_if:
            return True
        other, wanted = self.show_if
        value = answers.get(other)
        wanted = wanted if isinstance(wanted, tuple) else (wanted,)
        if isinstance(value, list):
            return any(v in wanted for v in value)
        return value in wanted


@dataclass(frozen=True)
class Section:
    id: str
    title: str
    intro: str
    services: frozenset
    questions: tuple = field(default_factory=tuple)
    documents: bool = False


def _opts(*pairs: str) -> tuple:
    """Options from 'value:Label' strings"""
    return tuple(tuple(p.split(':', 1)) for p in pairs)


YES_NO = _opts('sim:Sim', 'nao:Não')
DIFFICULTY = _opts(
    'nenhuma:Nenhuma',
    'leve:Leve',
    'moderada:Moderada',
    'muita:Muita',
    'nao_consigo:Não consigo',
)

URGENT = 'urgent'
MEDICAL = 'medical'

# Warning signs: (question, option, level, guidance), the urgent ones first. The
# texts guide, they never diagnose; the team sees every sign in the report.
WARNING_SIGNS = (
    (
        'sinais_alerta',
        'bexiga_intestino',
        URGENT,
        'Perda de controle da urina ou das fezes, ou dormência na região entre as pernas, '
        'pedem atendimento médico de urgência hoje (pronto-socorro).',
    ),
    (
        'sinais_alerta',
        'fraqueza_progressiva',
        URGENT,
        'Fraqueza que vem piorando nas pernas ou nos braços pede avaliação médica o quanto antes.',
    ),
    (
        'parq_dor_peito',
        'sim',
        URGENT,
        'Dor no peito em repouso ou durante esforço pede avaliação médica antes de qualquer '
        'exercício. Se a dor estiver acontecendo agora, ligue 192 (SAMU).',
    ),
    (
        'sinais_alerta',
        'perda_peso',
        MEDICAL,
        'Perda de peso sem explicação deve ser avaliada por um médico.',
    ),
    (
        'sinais_alerta',
        'febre',
        MEDICAL,
        'Febre junto com a dor deve ser avaliada por um médico.',
    ),
    (
        'sinais_alerta',
        'dor_noturna',
        MEDICAL,
        'Dor forte à noite que não melhora com nenhuma posição deve ser avaliada por um médico.',
    ),
    (
        'sinais_alerta',
        'trauma',
        MEDICAL,
        'Depois de uma queda ou acidente forte recente, procure avaliação médica (e um exame, se '
        'o médico indicar) antes da fisioterapia.',
    ),
    (
        'sinais_alerta',
        'cancer',
        MEDICAL,
        'Com histórico de câncer, combine com o seu médico o início do acompanhamento.',
    ),
    (
        'parq_coracao',
        'sim',
        MEDICAL,
        'Com problema no coração ou pressão alta diagnosticados, peça liberação do seu médico '
        'para os exercícios.',
    ),
    (
        'parq_tontura',
        'sim',
        MEDICAL,
        'Tontura ou desmaio nos últimos 12 meses devem ser avaliados por um médico antes de '
        'treinar.',
    ),
    (
        'gestante',
        'sim',
        MEDICAL,
        'Na gestação, o acompanhamento é ajustado com a liberação do seu obstetra.',
    ),
)

SECTIONS = (
    Section(
        'sobre_voce',
        'Sobre você',
        'Seu nome e e-mail já vêm da sua conta. Só o que falta para te conhecermos.',
        ALL,
        (
            Question(
                'data_nascimento',
                'Data de nascimento',
                'date',
                required=True,
                profile='birthdate',
            ),
            Question(
                'sexo',
                'Sexo',
                'single',
                _opts('feminino:Feminino', 'masculino:Masculino', 'outro:Prefiro não dizer'),
                required=True,
            ),
            Question(
                'whatsapp',
                'WhatsApp para contato',
                'text',
                hint='Com DDD. A equipe usa só para falar sobre o seu acompanhamento.',
                required=True,
            ),
            Question('cidade', 'Cidade onde mora', 'text'),
            Question('profissao', 'Profissão ou ocupação', 'text'),
            Question(
                'altura',
                'Altura',
                'number',
                unit='cm',
                minimum=100,
                maximum=230,
                required=True,
            ),
            Question(
                'peso', 'Peso atual', 'number', unit='kg', minimum=25, maximum=350, required=True
            ),
        ),
    ),
    # Physiotherapy, steps 1 to 3: why, history and pain
    Section(
        'motivo',
        'O que te traz à fisioterapia',
        'Conte com as suas palavras. Não precisa usar termos técnicos.',
        frozenset({PHYSIO}),
        (
            Question(
                'motivo_procura',
                'Qual o principal motivo da procura?',
                'single',
                _opts(
                    'dor:Dor',
                    'lesao:Lesão recente',
                    'pos_operatorio:Recuperação de cirurgia',
                    'limitacao:Limitação de movimento',
                    'esporte:Voltar ao esporte ou à academia',
                    'prevencao:Prevenção e postura',
                    'outro:Outro',
                ),
                required=True,
            ),
            Question(
                'queixa_principal',
                'Qual é a sua principal queixa hoje?',
                'longtext',
                hint='Ex.: dor no joelho direito ao subir escadas há dois meses.',
                required=True,
            ),
        ),
    ),
    Section(
        'historico_condicao',
        'Histórico do problema',
        'Como tudo começou e o que já foi feito.',
        frozenset({PHYSIO}),
        (
            Question(
                'inicio',
                'Quando começou?',
                'single',
                _opts(
                    'menos_2_semanas:Há menos de 2 semanas',
                    '2_6_semanas:Entre 2 e 6 semanas',
                    '6_semanas_3_meses:Entre 6 semanas e 3 meses',
                    'mais_3_meses:Há mais de 3 meses',
                ),
                required=True,
            ),
            Question(
                'como_comecou',
                'Como começou?',
                'single',
                _opts(
                    'trauma:De repente, depois de uma queda, pancada ou esforço',
                    'gradual:Aos poucos, sem um motivo claro',
                    'cirurgia:Depois de uma cirurgia',
                    'nao_sei:Não sei dizer',
                ),
            ),
            Question('tem_diagnostico', 'Algum médico já deu um diagnóstico?', 'yesno', YES_NO),
            Question(
                'diagnostico',
                'Qual foi o diagnóstico?',
                'text',
                show_if=('tem_diagnostico', 'sim'),
            ),
            Question(
                'exames',
                'Já fez algum destes exames para este problema?',
                'multi',
                _opts(
                    'raio_x:Raio-X',
                    'ressonancia:Ressonância magnética',
                    'ultrassom:Ultrassom',
                    'tomografia:Tomografia',
                    'eletroneuromiografia:Eletroneuromiografia',
                    'nenhum:Nenhum',
                ),
                hint='Se tiver os laudos, você pode anexar no fim.',
            ),
            Question(
                'tratamentos_anteriores',
                'Já tratou este problema antes?',
                'multi',
                _opts(
                    'fisioterapia:Fisioterapia',
                    'medicacao:Remédios',
                    'infiltracao:Infiltração',
                    'acupuntura:Acupuntura',
                    'quiropraxia:Quiropraxia',
                    'nenhum:Ainda não',
                ),
            ),
            Question(
                'cirurgia_condicao',
                'Fez cirurgia por causa deste problema?',
                'yesno',
                YES_NO,
            ),
            Question(
                'cirurgia_detalhes',
                'Qual cirurgia e quando?',
                'text',
                show_if=('cirurgia_condicao', 'sim'),
            ),
            Question(
                'evolucao',
                'Como está evoluindo?',
                'single',
                _opts(
                    'melhorando:Melhorando',
                    'igual:Igual',
                    'piorando:Piorando',
                    'varia:Vai e volta',
                ),
            ),
        ),
    ),
    Section(
        'dor',
        'Sua dor',
        'Toque nas regiões do corpo onde sente dor, na frente e nas costas.',
        frozenset({PHYSIO}),
        (
            Question('tem_dor', 'Você sente dor?', 'yesno', YES_NO, required=True),
            Question(
                'regioes_dor',
                'Onde dói?',
                'body',
                required=True,
                show_if=('tem_dor', 'sim'),
            ),
            Question(
                'dor_agora',
                'Quanto dói agora?',
                'scale',
                minimum=0,
                maximum=10,
                hint='0 = sem dor, 10 = a pior dor que você consegue imaginar',
                required=True,
                show_if=('tem_dor', 'sim'),
            ),
            Question(
                'dor_pior',
                'E nos piores momentos?',
                'scale',
                minimum=0,
                maximum=10,
                show_if=('tem_dor', 'sim'),
            ),
            Question(
                'frequencia_dor',
                'Com que frequência?',
                'single',
                _opts(
                    'constante:O tempo todo',
                    'diaria:Todos os dias, em alguns momentos',
                    'as_vezes:Algumas vezes por semana',
                    'raramente:Raramente',
                ),
                show_if=('tem_dor', 'sim'),
            ),
            Question(
                'duracao_dor',
                'Quando aparece, quanto tempo dura?',
                'single',
                _opts(
                    'segundos:Segundos ou poucos minutos',
                    'horas:Algumas horas',
                    'dia_todo:O dia todo',
                ),
                show_if=('tem_dor', 'sim'),
            ),
            Question(
                'tipo_dor',
                'Como é a dor?',
                'multi',
                _opts(
                    'pontada:Pontada ou fisgada',
                    'queimacao:Queimação',
                    'latejante:Latejante',
                    'peso:Peso ou pressão',
                    'choque:Choque',
                    'formigamento:Formigamento',
                    'dormencia:Dormência',
                    'rigidez:Rigidez',
                ),
                show_if=('tem_dor', 'sim'),
            ),
            Question(
                'momento_dor',
                'A dor aparece mais…',
                'single',
                _opts(
                    'repouso:Em repouso',
                    'movimento:Durante o movimento',
                    'ambos:Nos dois casos',
                ),
                show_if=('tem_dor', 'sim'),
            ),
            Question(
                'piora',
                'O que piora?',
                'multi',
                _opts(
                    'movimento:Movimentar',
                    'sentado:Ficar muito tempo sentado',
                    'em_pe:Ficar muito tempo em pé',
                    'acordar:Ao acordar',
                    'fim_dia:No fim do dia',
                    'esforco:Fazer força',
                    'frio:Frio',
                ),
                show_if=('tem_dor', 'sim'),
            ),
            Question(
                'melhora',
                'O que alivia?',
                'multi',
                _opts(
                    'repouso:Repouso',
                    'movimento_leve:Movimento leve',
                    'calor:Calor',
                    'gelo:Gelo',
                    'remedio:Remédio',
                    'alongamento:Alongamento',
                    'nada:Nada alivia',
                ),
                show_if=('tem_dor', 'sim'),
            ),
            Question(
                'irradia',
                'A dor "corre" para outra parte do corpo (braço, perna)?',
                'yesno',
                YES_NO,
                show_if=('tem_dor', 'sim'),
            ),
            Question(
                'irradia_onde',
                'Para onde?',
                'text',
                show_if=('irradia', 'sim'),
            ),
            Question(
                'sintomas_associados',
                'Sente mais alguma coisa junto?',
                'multi',
                _opts(
                    'formigamento:Formigamento',
                    'dormencia:Dormência',
                    'fraqueza:Fraqueza',
                    'inchaco:Inchaço',
                    'estalos:Estalos',
                    'travamento:Travamento',
                    'instabilidade:Sensação de que a articulação "falseia"',
                    'nenhum:Nada disso',
                ),
                show_if=('tem_dor', 'sim'),
            ),
        ),
    ),
    # Physiotherapy step 4, shared with training: the same history serves both
    Section(
        'musculoesqueletico',
        'Lesões e limitações',
        'Problemas de músculos, ossos e articulações, de agora ou do passado.',
        frozenset({PHYSIO, TRAINING}),
        (
            Question(
                'historico_lesoes',
                'Já teve algum destes?',
                'multi',
                _opts(
                    'lesao_muscular:Lesão muscular (estiramento, ruptura)',
                    'tendinopatia:Tendinite ou tendinopatia',
                    'ligamento:Lesão de ligamento',
                    'entorse:Entorse ("torção")',
                    'fratura:Fratura',
                    'hernia:Hérnia de disco',
                    'articulacao:Dor nas articulações',
                    'cirurgia_ortopedica:Cirurgia ortopédica',
                    'nenhum:Nenhum',
                ),
                required=True,
            ),
            Question(
                'lesoes_detalhes',
                'Conte um pouco: onde, quando e se ainda incomoda.',
                'longtext',
                show_if=(
                    'historico_lesoes',
                    (
                        'lesao_muscular',
                        'tendinopatia',
                        'ligamento',
                        'entorse',
                        'fratura',
                        'hernia',
                        'articulacao',
                        'cirurgia_ortopedica',
                    ),
                ),
            ),
            Question(
                'limitacao_movimento',
                'Há algum movimento que você não consegue ou evita fazer?',
                'yesno',
                YES_NO,
            ),
            Question(
                'limitacao_detalhes',
                'Qual movimento?',
                'text',
                show_if=('limitacao_movimento', 'sim'),
            ),
        ),
    ),
    # Physiotherapy step 5 for everyone: the health history is asked once
    Section(
        'saude',
        'Sua saúde',
        'Informações que ajudam os profissionais a cuidar de você com segurança.',
        ALL,
        (
            Question(
                'condicoes',
                'Tem alguma destas condições?',
                'multi',
                _opts(
                    'hipertensao:Pressão alta',
                    'diabetes:Diabetes',
                    'cardiaca:Doença do coração',
                    'colesterol:Colesterol ou triglicérides alto',
                    'tireoide:Tireoide',
                    'respiratoria:Asma ou doença respiratória',
                    'neurologica:Doença neurológica (AVC, epilepsia, Parkinson…)',
                    'reumatologica:Doença reumática (artrite, lúpus, fibromialgia…)',
                    'renal:Doença nos rins',
                    'gastrointestinal:Problema no estômago ou intestino',
                    'ansiedade_depressao:Ansiedade ou depressão',
                    'outra:Outra',
                    'nenhum:Nenhuma',
                ),
                required=True,
            ),
            Question(
                'condicoes_outra',
                'Qual outra condição?',
                'text',
                show_if=('condicoes', 'outra'),
            ),
            Question(
                'usa_medicamentos',
                'Usa algum remédio todos os dias?',
                'yesno',
                YES_NO,
                required=True,
            ),
            Question(
                'medicamentos',
                'Quais remédios?',
                'text',
                show_if=('usa_medicamentos', 'sim'),
            ),
            Question('cirurgias', 'Já fez alguma cirurgia (de qualquer tipo)?', 'yesno', YES_NO),
            Question(
                'cirurgias_detalhes',
                'Quais e quando?',
                'text',
                show_if=('cirurgias', 'sim'),
            ),
            Question(
                'restricao_medica',
                'Algum médico pediu para evitar algum esforço ou alimento?',
                'yesno',
                YES_NO,
            ),
            Question(
                'restricao_detalhes',
                'Qual restrição?',
                'text',
                show_if=('restricao_medica', 'sim'),
            ),
            Question(
                'gestante',
                'Está grávida ou amamentando?',
                'single',
                _opts('sim:Sim', 'nao:Não'),
                show_if=('sexo', 'feminino'),
            ),
            Question(
                'fuma',
                'Fuma?',
                'single',
                _opts('nao:Não', 'parei:Parei', 'sim:Sim'),
            ),
            Question(
                'alcool',
                'Bebida alcoólica',
                'single',
                _opts(
                    'nao:Não bebo',
                    'social:Socialmente',
                    'semanal:Toda semana',
                    'diario:Quase todo dia',
                ),
            ),
            Question(
                'sono',
                'Quantas horas dorme por noite?',
                'single',
                _opts('menos_6:Menos de 6', '6_7:6 a 7', '7_8:7 a 8', 'mais_8:Mais de 8'),
            ),
        ),
    ),
    # Warning signs: physiotherapy screening and the PAR-Q questions of training
    Section(
        'seguranca',
        'Para sua segurança',
        'Algumas perguntas rápidas. Se algo pedir atenção médica, avisamos na hora.',
        frozenset({PHYSIO, TRAINING}),
        (
            Question(
                'sinais_alerta',
                'Nas últimas semanas, teve algum destes?',
                'multi',
                _opts(
                    'perda_peso:Perda de peso sem motivo',
                    'febre:Febre junto com a dor',
                    'dor_noturna:Dor forte à noite que não melhora em nenhuma posição',
                    'bexiga_intestino:Perda de controle da urina ou das fezes, ou dormência '
                    'entre as pernas',
                    'fraqueza_progressiva:Fraqueza que vem piorando nas pernas ou nos braços',
                    'trauma:Queda ou acidente forte recente',
                    'cancer:Histórico de câncer',
                    'nenhum:Nenhum destes',
                ),
                required=True,
                services=frozenset({PHYSIO}),
            ),
            Question(
                'parq_coracao',
                'Algum médico já disse que você tem problema no coração ou pressão alta?',
                'yesno',
                YES_NO,
                required=True,
                services=frozenset({TRAINING}),
            ),
            Question(
                'parq_dor_peito',
                'Sente dor no peito em repouso ou quando faz esforço?',
                'yesno',
                YES_NO,
                required=True,
                services=frozenset({TRAINING, PHYSIO}),
            ),
            Question(
                'parq_tontura',
                'Teve tontura forte ou desmaio nos últimos 12 meses?',
                'yesno',
                YES_NO,
                required=True,
                services=frozenset({TRAINING}),
            ),
        ),
    ),
    # Physiotherapy step 6
    Section(
        'funcionalidade',
        'Seu dia a dia',
        'Quanta dificuldade você tem hoje em cada atividade?',
        frozenset({PHYSIO}),
        (
            Question(
                'dificuldades',
                'Dificuldade em…',
                'grid',
                DIFFICULTY,
                rows=_opts(
                    'caminhar:Caminhar',
                    'agachar:Agachar',
                    'correr:Correr',
                    'escadas:Subir escadas',
                    'levantar_cadeira:Levantar da cadeira',
                    'em_pe:Ficar em pé por um tempo',
                    'domesticas:Tarefas de casa',
                    'trabalhar:Trabalhar',
                    'esportes:Praticar esportes',
                ),
            ),
        ),
    ),
    # Physiotherapy step 7
    Section(
        'objetivos_reabilitacao',
        'O que você quer alcançar',
        'Marque tudo o que for importante para você.',
        frozenset({PHYSIO}),
        (
            Question(
                'objetivos_reabilitacao',
                'Objetivos com a fisioterapia',
                'multi',
                _opts(
                    'reduzir_dor:Reduzir a dor',
                    'mobilidade:Recuperar a mobilidade',
                    'forca:Recuperar a força',
                    'equilibrio:Melhorar o equilíbrio',
                    'funcional:Voltar às atividades do dia a dia',
                    'esporte:Voltar ao esporte',
                    'academia:Voltar à academia',
                    'pos_operatorio:Recuperar de uma cirurgia',
                ),
                required=True,
            ),
            Question(
                'objetivo_detalhe',
                'Tem alguma meta específica? (opcional)',
                'text',
                hint='Ex.: correr 5 km de novo, brincar com meu filho sem dor.',
            ),
        ),
    ),
    # Training
    Section(
        'treino',
        'Seu treino',
        'Para montar um treino que caiba na sua rotina.',
        frozenset({TRAINING}),
        (
            Question(
                'objetivos_treino',
                'O que você quer com o treino?',
                'multi',
                _opts(
                    'emagrecer:Emagrecer',
                    'massa:Ganhar massa muscular',
                    'condicionamento:Melhorar o condicionamento',
                    'saude:Saúde e qualidade de vida',
                    'performance:Performance em um esporte',
                    'retorno:Voltar a treinar depois de uma pausa ou lesão',
                ),
                required=True,
            ),
            Question(
                'experiencia',
                'Qual a sua experiência com treino?',
                'single',
                _opts(
                    'nunca:Nunca treinei',
                    'iniciante:Menos de 6 meses',
                    'intermediario:De 6 meses a 2 anos',
                    'avancado:Mais de 2 anos',
                ),
                required=True,
            ),
            Question('pratica_hoje', 'Pratica alguma atividade hoje?', 'yesno', YES_NO),
            Question(
                'atividade_atual',
                'Qual e quantas vezes por semana?',
                'text',
                show_if=('pratica_hoje', 'sim'),
            ),
            Question(
                'dias_semana',
                'Quantos dias por semana pode treinar?',
                'single',
                _opts('1_2:1 a 2', '3_4:3 a 4', '5_mais:5 ou mais'),
                required=True,
            ),
            Question(
                'tempo_sessao',
                'Quanto tempo por treino?',
                'single',
                _opts('30:Até 30 min', '45:45 min', '60:1 hora', '90:1h30 ou mais'),
            ),
            Question(
                'local_treino',
                'Onde vai treinar?',
                'multi',
                _opts('academia:Academia', 'casa:Em casa', 'ar_livre:Ao ar livre'),
                required=True,
            ),
            Question(
                'equipamentos_casa',
                'Que equipamentos tem em casa?',
                'text',
                hint='Ex.: halteres, elástico, colchonete.',
                show_if=('local_treino', 'casa'),
            ),
            Question('preferencias_treino', 'Algo que gosta ou não gosta de fazer?', 'text'),
        ),
    ),
    # Nutrition
    Section(
        'objetivos_nutricao',
        'Seus objetivos com a alimentação',
        'O ponto de partida do seu plano alimentar.',
        frozenset({NUTRITION}),
        (
            Question(
                'objetivos_nutricao',
                'O que você quer com o acompanhamento nutricional?',
                'multi',
                _opts(
                    'emagrecer:Emagrecer',
                    'massa:Ganhar massa muscular',
                    'saude:Melhorar a saúde e os exames',
                    'performance:Render mais no esporte',
                    'reeducacao:Comer melhor, sem dieta radical',
                    'gestacao:Gestação ou amamentação',
                    'condicao:Cuidar de uma condição de saúde',
                ),
                required=True,
            ),
            Question(
                'historico_peso',
                'Nos últimos 6 meses, o seu peso…',
                'single',
                _opts('estavel:Ficou estável', 'ganhou:Aumentou', 'perdeu:Diminuiu'),
            ),
            Question('fez_dieta', 'Já fez dieta antes?', 'yesno', YES_NO),
            Question(
                'dietas_detalhes',
                'Como foi? O que funcionou e o que não funcionou?',
                'text',
                show_if=('fez_dieta', 'sim'),
            ),
        ),
    ),
    Section(
        'rotina_alimentar',
        'Sua rotina alimentar',
        'Sem julgamentos: o plano parte de como você come hoje.',
        frozenset({NUTRITION}),
        (
            Question(
                'refeicoes_dia',
                'Quantas refeições faz por dia?',
                'single',
                _opts('1_2:1 a 2', '3:3', '4_5:4 a 5', '6_mais:6 ou mais'),
                required=True,
            ),
            Question(
                'padrao_alimentar',
                'Como você se alimenta?',
                'single',
                _opts(
                    'onivoro:Como de tudo',
                    'vegetariano:Vegetariano',
                    'vegano:Vegano',
                    'outro:Outro',
                ),
            ),
            Question(
                'alergias',
                'Tem alergia ou intolerância a algum alimento?',
                'multi',
                _opts(
                    'lactose:Lactose',
                    'gluten:Glúten',
                    'frutos_mar:Frutos do mar',
                    'castanhas:Amendoim ou castanhas',
                    'ovo:Ovo',
                    'outra:Outra',
                    'nenhum:Nenhuma',
                ),
                required=True,
            ),
            Question(
                'alergias_outra',
                'Qual outra?',
                'text',
                show_if=('alergias', 'outra'),
            ),
            Question(
                'come_fora',
                'Com que frequência come fora ou pede comida?',
                'single',
                _opts(
                    'raramente:Raramente', 'as_vezes:Algumas vezes por semana', 'diario:Todo dia'
                ),
            ),
            Question(
                'agua',
                'Quanta água bebe por dia?',
                'single',
                _opts('menos_1l:Menos de 1 litro', '1_2l:1 a 2 litros', 'mais_2l:Mais de 2 litros'),
            ),
            Question(
                'intestino',
                'Como funciona o seu intestino?',
                'single',
                _opts(
                    'regular:Todo dia ou quase',
                    'preso:Preso',
                    'solto:Solto',
                    'alterna:Alterna',
                ),
            ),
            Question('gosta', 'Alimentos que você gosta e não quer tirar', 'text'),
            Question('nao_gosta', 'Alimentos que não gosta', 'text'),
            Question('suplementos', 'Usa algum suplemento?', 'yesno', YES_NO),
            Question(
                'suplementos_quais',
                'Quais?',
                'text',
                show_if=('suplementos', 'sim'),
            ),
        ),
    ),
    # Physiotherapy step 8
    Section(
        'documentos',
        'Exames e documentos',
        'Se tiver, anexe exames de imagem, laudos, encaminhamentos ou relatórios de tratamentos '
        'anteriores (foto ou PDF). É opcional.',
        frozenset({PHYSIO}),
        documents=True,
    ),
    Section(
        'consentimento',
        'Para terminar',
        'Os seus dados de saúde são usados só para montar o seu acompanhamento.',
        ALL,
        (
            Question(
                'consentimento',
                'Autorizo o ALMOVA e os profissionais da equipe a usar estas informações de saúde '
                'para avaliar e montar o meu acompanhamento, conforme a política de privacidade.',
                'consent',
                required=True,
            ),
        ),
    ),
)

CONSENT_VERSION = '1'
"""Version of the consent text above, recorded with the consent"""


def clean_services(services) -> list[str]:
    """The known services in a fixed order, at least one"""
    chosen = [s for s in SERVICES if s in set(services or ())]
    return chosen


def sections_for(services) -> list[Section]:
    """The form for the chosen services, each shared section and question once"""
    chosen = set(clean_services(services))
    result = []
    for section in SECTIONS:
        if not section.services & chosen:
            continue
        questions = tuple(q for q in section.questions if q.services & chosen)
        if not questions and not section.documents:
            continue
        result.append(
            Section(
                section.id,
                section.title,
                section.intro,
                section.services,
                questions,
                section.documents,
            )
        )
    return result


def questions_for(services) -> dict[str, Question]:
    return {q.id: q for s in sections_for(services) for q in s.questions}


def form_json(services) -> list[dict]:
    """The form as the web app renders it"""
    sections = []
    for section in sections_for(services):
        sections.append(
            {
                'id': section.id,
                'title': section.title,
                'intro': section.intro,
                'documents': section.documents,
                'questions': [
                    {
                        'id': q.id,
                        'label': q.label,
                        'kind': q.kind,
                        'options': [{'value': v, 'label': lbl} for v, lbl in q.options],
                        'rows': [{'value': v, 'label': lbl} for v, lbl in q.rows],
                        'required': q.required,
                        'show_if': (
                            {
                                'question': q.show_if[0],
                                'values': list(
                                    q.show_if[1]
                                    if isinstance(q.show_if[1], tuple)
                                    else (q.show_if[1],)
                                ),
                            }
                            if q.show_if
                            else None
                        ),
                        'hint': q.hint,
                        'unit': q.unit,
                        'min': q.minimum,
                        'max': q.maximum,
                    }
                    for q in section.questions
                ],
            }
        )
    return sections


class AnswerError(ValueError):
    pass


def clean_answer(question: Question, value):
    """The answer in its stored form, or AnswerError when it does not fit"""
    if value in (None, '', []):
        return None
    kind = question.kind
    values = {v for v, _label in question.options}
    if kind in ('text', 'longtext'):
        if not isinstance(value, str):
            raise AnswerError('texto esperado')
        if question.id in PHONE_QUESTIONS and not 10 <= len(re.sub(r'\D', '', value)) <= 13:
            raise AnswerError('número com DDD esperado')
        return value.strip()[:MAX_TEXT] or None
    if kind in ('single', 'yesno'):
        if value not in values:
            raise AnswerError('opção desconhecida')
        return value
    if kind == 'multi':
        if not isinstance(value, list) or not set(value) <= values:
            raise AnswerError('opções desconhecidas')
        chosen = [v for v, _label in question.options if v in value]
        # "None of these" excludes the others
        if NONE in chosen and len(chosen) > 1:
            chosen = [v for v in chosen if v != NONE]
        return chosen
    if kind in ('number', 'scale'):
        try:
            number = float(value)
        except (TypeError, ValueError) as exc:
            raise AnswerError('número esperado') from exc
        if question.minimum is not None and number < question.minimum:
            raise AnswerError(f'mínimo {question.minimum:g}')
        if question.maximum is not None and number > question.maximum:
            raise AnswerError(f'máximo {question.maximum:g}')
        return int(number) if kind == 'scale' or number.is_integer() else round(number, 1)
    if kind == 'date':
        try:
            date = datetime.date.fromisoformat(str(value))
        except ValueError as exc:
            raise AnswerError('data inválida') from exc
        today = datetime.date.today()
        if not today.replace(year=today.year - 110) <= date <= today:
            raise AnswerError('data fora do intervalo')
        return date.isoformat()
    if kind == 'body':
        if not isinstance(value, list) or not set(value) <= set(BODY_REGIONS):
            raise AnswerError('região desconhecida')
        return [r for r in BODY_REGIONS if r in value]
    if kind == 'grid':
        rows = {r for r, _label in question.rows}
        if (
            not isinstance(value, dict)
            or not set(value) <= rows
            or not set(value.values()) <= values
        ):
            raise AnswerError('respostas da tabela inválidas')
        return {r: value[r] for r, _label in question.rows if r in value}
    if kind == 'consent':
        if value is not True:
            raise AnswerError('marque para concordar')
        return True
    raise AnswerError('tipo desconhecido')


def clean_answers(answers: dict, services) -> tuple[dict, dict]:
    """
    The known answers of the chosen services in their stored form, and the
    errors per question. Unknown keys are dropped.
    """
    questions = questions_for(services)
    cleaned, errors = {}, {}
    for key, value in (answers or {}).items():
        question = questions.get(key)
        if question is None:
            continue
        try:
            stored = clean_answer(question, value)
        except AnswerError as exc:
            errors[key] = str(exc)
            continue
        if stored is not None:
            cleaned[key] = stored
    return cleaned, errors


def missing(answers: dict, services) -> list[str]:
    """Required questions that are visible with these answers and still empty"""
    return [
        q.id
        for q in questions_for(services).values()
        if q.required and q.visible(answers) and answers.get(q.id) in (None, '', [], {})
    ]


def warning_signs(answers: dict, services) -> list[dict]:
    """The warning signs in the answers, the urgent ones first"""
    questions = questions_for(services)
    found = []
    for question_id, option, level, guidance in WARNING_SIGNS:
        question = questions.get(question_id)
        if question is None or not question.visible(answers):
            continue
        value = answers.get(question_id)
        hit = option in value if isinstance(value, list) else value == option
        if hit:
            found.append(
                {'question': question_id, 'option': option, 'level': level, 'text': guidance}
            )
    return found


def _label(question: Question, value) -> str:
    options = dict(question.options)
    if question.kind == 'multi':
        return ', '.join(options.get(v, v) for v in value)
    if question.kind == 'body':
        return ', '.join(BODY_REGIONS.get(v, v) for v in value)
    if question.kind == 'grid':
        rows = dict(question.rows)
        return '; '.join(f'{rows.get(r, r)}: {options.get(v, v)}' for r, v in value.items())
    if question.kind == 'consent':
        return 'Sim'
    if question.kind in ('single', 'yesno'):
        return options.get(value, value)
    if question.kind == 'date':
        return datetime.date.fromisoformat(value).strftime('%d/%m/%Y')
    return f'{value:g} {question.unit}'.strip() if isinstance(value, (int, float)) else str(value)


def report(answers: dict, services) -> list[dict]:
    """Every answered question with its readable answer, section by section"""
    sections = []
    for section in sections_for(services):
        items = [
            {'id': q.id, 'question': q.label, 'answer': _label(q, answers[q.id])}
            for q in section.questions
            if q.visible(answers) and answers.get(q.id) not in (None, '', [], {})
        ]
        if items:
            sections.append({'id': section.id, 'title': section.title, 'items': items})
    return sections


SUMMARY_QUESTIONS = (
    'objetivos_nutricao',
    'objetivos_treino',
    'objetivos_reabilitacao',
    'queixa_principal',
    'regioes_dor',
    'dor_agora',
    'condicoes',
    'medicamentos',
    'historico_lesoes',
    'restricao_detalhes',
)


def summary(answers: dict, services) -> list[tuple[str, str]]:
    """The main points for the notice to the team: goals, complaint, conditions"""
    questions = questions_for(services)
    lines = []
    for question_id in SUMMARY_QUESTIONS:
        question = questions.get(question_id)
        value = answers.get(question_id)
        if question is None or value in (None, '', []) or not question.visible(answers):
            continue
        lines.append((question.label, _label(question, value)))
    return lines
